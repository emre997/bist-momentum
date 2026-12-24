/* Kıyas › Evim: üç bölüm (Alsam mı?, Fiyatlar, Benim evim) ve «Ev için şimdi mi, sonra mı?» kartı.
   Kart, paranın bugün durduğu yere göre cevap verir: ne kadar elverişli, beklemek ne zaman işe yarar? Tanımlar hesaptan önce yazıldı (EK 36, 38). Yalnız gösterir, kararı değiştirmez. gecmisten.js'ten sonra yüklenir. */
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
const EV_PARA = { ppf: ['PPF'], altin: ['Altın'], usd: ['Dolar'], bist: ['Borsa'], kredi: ['Kredi'] };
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
const EV_SOZ = { 1: 'Beklemek pahalıya gelebilir.', '-1': 'Fiyat için acele yok.', 0: 'Başa baş.' };
const evTaksit = (tutar, yillik, ay) => { const r = (1 + yillik / 100) ** (1 / 12) - 1; return tutar * r / (1 - (1 + r) ** -ay); };
const evDonem = (L) => (L.length ? 1 + L.filter((i, j) => j && i - L[j - 1] > 6).length : 0);
/* Beklemek ne zaman işe yarar? (EK 38) Ev son 12 aydaki gibi artarsa paranın 12 ayda ne yapması gerekir ve geçmişte bunu ne sıklıkta yaptı; paranın ve ev piyasasının bugünkü hâline benzeyen aylarda ne oldu? */
function evHesap(C, h, v, kira) {
  const B = gcSeri(C), Q = B.S, kay = B.ay.length - (C.iT + 1), n = B.n, P = C.K.s[h], T = C.iT, M = evKosul(C, h), K = nbOn().konut.kredi, faizAy = (i) => K.seri[i - C.K.ay.indexOf(K.bas)], TH = typeof THV === 'function' ? THV() : null, k = kira / 100, F = Q.tufe, son = (L) => L && L.H && L.H[L.H.length - 1];
  const dg = (a, i) => a[i] / a[i - 12] - 1, e = dg(P, T), hedef = (1 + e) * (1 + k) - 1, usd = nbOn().dolar ? nbOn().dolar.p : null, bd = TH && son(TH.L.dolar), be = TH && son(TH.L.enf), y = TH && TH.yuz && TH.yuz.L.find((x) => x[0] === 'ppf'), d = bd && usd ? bd.o / usd - 1 : dg(Q.usd, n), enf = be ? be.o / 100 : dg(F, n), g = y ? (y[1] / 100) ** (12 / TH.yuz.ay) - 1 : D.ppf && D.ppf.ret12 ? D.ppf.ret12 / 100 : dg(Q.ppf, n);
  const ons = Q.altin.map((x, i) => x / Q.usd[i]), reel = (a, i) => a[i + 12] / a[i] / (F[i + 12] / F[i]) - 1, reelEv = (i) => P[i + 12] / P[i] / (F[i + kay + 12] / F[i + kay]) - 1, i0 = B.ay.indexOf('2001-01'), uz = []; for (let i = i0; i + 12 <= n; i++) uz.push(i);
  const durum = (i) => (v === 'altin' ? dg(Q.altin, i) >= dg(Q.ppf, i) : v === 'bist' ? Q.bist[i] >= Q.bist.slice(i - 9, i + 1).reduce((a, b) => a + b, 0) / 10 : v === 'kredi' ? true : dg(Q.ppf, i) >= dg(F, i)), bu = durum(n); // paranın kendi durumu
  const grup0 = evGrup(M.get(T)), ayni = (i) => evGrup(M.get(i)) === grup0, tk = [...M.keys()].filter((i) => i + 12 <= T), pay = (L, sart, ol) => { let S = L.filter(sart), t = true; if (S.length < 24 || evDonem(S) < 3) { S = L; t = false; } return { p: S.filter(ol).length / S.length * 100, ay: S.length, d: evDonem(S), sart: t }; };
  let x, q; const yon = ons[n] >= ons[n - 6];
  if (v === 'altin') { x = (1 + hedef) / (1 + d) - 1; q = pay(uz.filter((i) => i >= 6), (i) => (ons[i] >= ons[i - 6]) === yon, (i) => ons[i + 12] / ons[i] - 1 >= x); }
  else if (v === 'usd' || v === 'bist') { x = hedef; const r = (1 + x) / (1 + enf) - 1; q = pay(uz.filter((i) => i >= 12), (i) => durum(i) === bu, (i) => reel(Q[v], i) >= r); }
  else { x = (1 + (v === 'ppf' ? g : faizAy(T) / 100)) / (1 + k) - 1; const r = (1 + x) / (1 + enf) - 1; q = pay(tk, ayni, (i) => reelEv(i) < r); }
  const w = (i) => P[i + 12] / P[i] * (1 + k) > (v === 'kredi' ? 1 + faizAy(i) / 100 : C.K.s[v][i + 12] / C.K.s[v][i]), oz = (L) => ({ p: L.length ? L.filter(w).length / L.length * 100 : 0, ay: L.length, d: evDonem(L), ok: L.length >= 8 && evDonem(L) >= 2, L }), c = oz(tk.filter((i) => ayni(i) && durum(i + kay) === bu)), N = oz(tk).p;
  const kendi = v === 'kredi' ? null : oz(Array.from({ length: Math.max(0, T - 12 - 11) }, (_, i) => i + 12).filter((i) => i + 12 <= T && durum(i + kay) === bu)); // yalnız paranın durumu aynı, 2011'den beri
  const kr = c.ok ? (c.p <= 40 && c.p <= N - 10 && q.p >= 50 ? -1 : c.p >= 60 && c.p >= N + 10 && q.p <= 50 ? 1 : 0) : q.p >= 60 ? -1 : q.p <= 40 ? 1 : 0;
  return { e: e * 100, hedef: hedef * 100, x: x * 100, q, c, kendi, n: N, k: kr, bu, yon, d: d * 100, dSev: bd ? bd.o : null, g: g * 100, faiz: faizAy(T), grup: grup0, cogu: kendi && kendi.ok ? evCogu(C, kendi.L) : '' };
}
function evCogu(C, L) { // ayların çoğu tek bir döneme düşüyorsa onun yılları
  let b = [], s = []; L.forEach((i, j) => { if (j && i - L[j - 1] > 6) s = []; s.push(i); if (s.length > b.length) b = s.slice(); }); if (b.length < L.length * 0.6) return ''; const y = [b[0], b[b.length - 1]].map((i) => C.K.ay[i].slice(0, 4)); return y[0] === y[1] ? y[0] : y.join('-');
}
function evElverisli(C, h, v) { // 0-100: para bugün, 2010'dan beri kendi aylarının yüzde kaçından çok ev alıyor; kredide faizin enflasyona farkı ayların kaçından ucuz
  if (v !== 'kredi') { const x = kyBozHesap(C, v, h); return x ? { p: Math.max(1, x.p) } : null; }
  const K = nbOn().konut.kredi, B = gcSeri(C), kay = B.ay.length - (C.iT + 1), F = B.S.tufe, b0 = C.K.ay.indexOf(K.bas), Y = []; for (let i = b0; i <= C.iT; i++) Y.push(K.seri[i - b0] - (F[i + kay] / F[i + kay - 12] - 1) * 100);
  const s = Y[Y.length - 1]; return { p: Math.max(1, Y.filter((q) => q >= s).length / Y.length * 100), fark: s };
}
const EV_SINAV = { ist: [94, 69, 35], tr: [93, 50, 42] }; // altın, 2013'ten beri, kira dahil: beklemenin şansı ≥60, 40-60, ≤40 dendiğinde bekleyen ne sıklıkta kazandı (EK 38)
function evBozKart(C) { const B = kyBozIc(C); return B ? `<div class="card" id="kyBoz">${kb('Neyi bozdurayım?')}${B.ic}</div>` : ''; } // kredi verisi gelmediyse koşullar hesaplanamaz, bu bölüm yine görünür
function evAlKart(C) {
  const h = KY.hedef, H = gcEvHal(C, h), o = gcEvHal(C, h, 1); if (!H) return ''; const P = ['ppf', 'altin', 'usd', 'bist'].filter((k) => C.mevcut.includes(k)).concat('kredi'), v = P.includes(EV_P) ? EV_P : P[0], kr = evKiraOran(), kd = EV_K ? kr : 0, X = evHesap(C, h, v, kd), E = evElverisli(C, h, v), R = evOlc(C, h, v, kd); if (!X || !E || !R) return ''; const lv = X.k && X.c.ok && (X.c.ay >= 24 || (R.lv === 2 && R[X.grup] && R[X.grup].k === X.k)) ? 2 : 1; // orta: benzer dönem çok ya da iki ölçü de aynı yönü gösteriyor
  const yer = h === 'tr' ? 'Türkiye' : 'İstanbul', S = C.K.s, T = C.iT, faiz = X.faiz, yz = (x) => `%${Math.round(x)}`, kre = v === 'kredi', p12 = D.ppf && D.ppf.ret12, bek = Math.round(X.q.p), M = D.market, altG = D.gold && D.gold.today, us = nbOn().dolar ? nbOn().dolar.p : null;
  const kac = (n) => (T - n >= 0 && S[v] ? ((S[v][T] / S[h][T]) / (S[v][T - n] / S[h][T - n]) - 1) * 100 : null), kutu = (a, b, c = '', alt = '') => `<div><div class="k1">${a}</div><div class="k2 ${c}">${b}</div>${alt ? `<small>${alt}</small>` : ''}</div>`;
  const say = kre ? `${kutu('Kredi faizi', `%${virgul(faiz, 1)}`, '', 'yıllık')}${kutu('Ev fiyatı', nbIsaretli(X.e), '', 'son 1 yıl')}${kutu('1 milyon TL', `${num(Math.round(evTaksit(1e6, faiz, 120) / 100) * 100)}`, '', '10 yıl, aylık taksit')}` : [[12, 'son 1 yılda'], [36, 'son 3 yılda'], [60, 'son 5 yılda']].map(([n, a]) => { const x = kac(n); return kutu(a, x === null ? '–' : Math.abs(x) < 0.5 ? '%0' : nbIsaretli(x), x === null || Math.abs(x) < 0.5 ? '' : kySinif(x)); }).join('');
  const el = E.p, ead = kyBozAd(el), ebas = kre ? 'Krediyle ev almak için' : `${{ ppf: "PPF'yi", altin: 'Altını', usd: 'Doları', bist: 'Hisseyi' }[v]} bozdurup ev almak için`;
  const eac = kre ? `Kredi faizi enflasyonun ${virgul(Math.abs(E.fark), 1)} puan ${E.fark >= 0 ? 'üstünde'  : 'altında'}. 2010'dan beri ayların ${yz(el)} kadarında kredi en az bu kadar pahalıydı.` : `${{ ppf: 'PPF', altin: 'Altın', usd: 'Dolar', bist: 'BIST100' }[v]} bugün, 2010'dan beri ayların ${yz(el)} kadarından daha çok ev alıyor.`;
  const xa = Math.abs(X.x), xs = yz(xa), ok = (a, b, d = 0) => `${nf(d).format(a)} → ${nf(d).format(b)}`, kat = 1 + X.x / 100, on = altG && us ? altG.gram * 31.1035 / us : null;
  const sart = v === 'altin' ? (X.x >= 0.5 ? `Ons 12 ayda <b>en az ${xs} artarsa</b>${on ? ` (${ok(on, Math.round(on * kat / 10) * 10)} dolar)` : ''}.` : `Ons 12 ayda <b>${xa < 0.5 ? 'yerinde kalsa bile' : `en çok ${xs} düşerse`}</b>.`) : v === 'usd' ? `Dolar 12 ayda <b>en az ${xs} artarsa</b>${us ? ` (${ok(us, us * kat, 1)} TL)` : ''}.${X.dSev ? ` Uzmanlar ${virgul(X.dSev, 1)} TL bekliyor.` : ''}` : v === 'bist' ? `BIST100 12 ayda <b>en az ${xs} artarsa</b> (${ok(M.xu100, Math.round(M.xu100 * kat / 10) * 10)}).`
    : `Ev fiyatı 12 ayda <b>en çok ${xs} artarsa</b>. Son 1 yılda ${yz(X.e)} arttı.${kre ? ' Daha çok artarsa krediyle şimdi almak kazanır.' : ''}`;
  const olc = !X.q.sart ? 'bütün aylarda' : v === 'altin' ? `ons 6 aydır ${X.yon ? 'yükselirken' : 'düşerken'}` : v === 'usd' ? `faiz enflasyonun ${X.bu ? 'üstündeyken' : 'altındayken'}` : v === 'bist' ? `borsa ${X.bu ? 'güçlüyken' : 'zayıfken'}` : 'ev piyasası bugünkü gibiyken';
  const var_ = [v === 'altin' ? `dolar ${X.dSev ? `uzmanların beklediği ${virgul(X.dSev, 0)} TL'ye çıkar` : `${yz(X.d)} artar`}` : v === 'ppf' ? `PPF 12 ayda net ${yz(X.g)} kazandırır` : '', v === 'ppf' || kre ? '' : `ev son 1 yıldaki gibi ${yz(X.e)} artar`, EV_K ? `kira yılda evin fiyatının %${virgul(kr, 1)} kadarı` : ''].filter(Boolean).join(', ');
  const hal = { ppf: `faiz ${X.bu ? 'enflasyonun üstünde' : 'enflasyonun altında'}`, altin: `altın ${X.bu ? "PPF'nin önünde" : "PPF'nin gerisinde"}`, usd: `faiz ${X.bu ? 'enflasyonun üstünde' : 'enflasyonun altında'}`, bist: `borsa ${X.bu ? 'güçlü' : 'zayıf'}` }[v], evh = { iyi: 'canlı', orta: 'karışık', zayif: 'zayıf' }[X.grup];
  const benz = kre ? `Ev piyasası bugünkü gibi olan ${X.c.ay} ayda ${el < 50 ? 'kredi çoğunlukla daha ucuzdu, yine de ' : ''}ev, faizi ayların ${yz(X.c.p)} kadarında geçti.` : X.c.ok ? `Hem ev piyasası hem ${{ ppf: 'faiz', altin: 'altın', usd: 'faiz', bist: 'borsa' }[v]} bugünkü gibi olan ${X.c.ay} ayda şimdi alan, ayların ${yz(X.c.p)} kadarında önde bitirdi.` : `<b>Geçmişte benzeri ${X.c.ay ? `çok az (${X.c.ay} ay)` : 'yok'}:</b> ev piyasası ${evh} ve ${hal}.${X.kendi && X.kendi.ok ? ` Ev piyasasına bakmadan, ${hal} olan ${X.kendi.ay} ayda${X.cogu ? ` (çoğu ${X.cogu})` : ''} şimdi alan ${yz(X.kendi.p)} kadarında öndeydi.` : ''}`;
  const kiraS = EV_K ? `Ödediğin kira hesapta. <button class="lnk" data-act="evKiraGit">Kiranı gir</button>` : "Yalnız fiyat karşılaştırıldı. Evi kiraya vereceksen Evet'i seç.";
  const not = v === 'ppf' && p12 && faiz > p12 ? `Paran yetiyorsa kredi pahalı: faizi yılda %${virgul(faiz, 1)}, PPF'nin son 1 yılı net %${virgul(p12, 1)}. ` : kre && p12 ? `Bu faiz, PPF'nin son 1 yıllık net getirisinin (%${virgul(p12, 1)}) ${faiz > p12 ? 'üstünde; peşinat büyüdükçe bedel düşer' : 'altında'}. ` : v === 'bist' ? 'BIST100 ile ölçüldü; senin hisselerin farklı hareket eder. ' : v === 'altin' ? 'Gram altın, ons ile doların çarpımıdır: dolar beklenenden çok artarsa onsun bu kadar artması gerekmez. ' : '';
  const tb = (g, a) => { const x = R[g]; return x ? `<div class="nb-t"><span>${a}</span><b>${yz(x.p)}</b><span>${x.ay} ay</span><span>${x.d}</span></div>` : ''; }, sv = EV_SINAV[h];
  const ic = `<p><b>Elverişlilik</b> bugünü anlatır: para, kendi geçmişine göre ne kadar ev alıyor? 80 ve üstü elverişli, 20 ve altı zayıf. Yarını söylemez.</p><p><b>Bekleme</b> önümüzdeki 12 ayı anlatır: ev son 1 yıldaki gibi artarsa beklemenin kazanması için ne olmalı, geçmişte bu ne sıklıkta oldu? Alış masrafını iki durumda da ödersin, bu yüzden hesapta yok.</p>
    <p><b>Benzer dönem</b>, hem ev piyasasının hem paranın bugünkü gibi olduğu aylardır (${yer}, 2015'ten beri). 8 aydan ya da 2 ayrı dönemden azsa yüzde verilmez, “benzeri yok” denir.</p>
    ${v === 'altin' ? `<div class="yol-k"><b>Bu kural geçmişte tuttu mu?</b> 2013'ten beri her ay, o günün bilgisiyle denendi (${yer}, kira dahil). Beklemenin şansı %60 ve üstü çıktığında bekleyen ayların %${sv[0]} kadarında kazandı, %40-60 çıktığında %${sv[1]}, %40 ve altında %${sv[2]}.</div>` : `<div class="nb-t h"><span>Yalnız ev piyasasına bakınca</span><span>${kre ? 'ev faizi geçti' : 'şimdi alan önde'}</span><span>örnek</span><span>dönem</span></div>${tb('iyi', '3-4 koşul')}${tb('orta', '2 koşul')}${tb('zayif', '0-1 koşul')}`}
    <div class="gv-k"><h4>Ne kadar güvenilir? ${gvIsaret(lv)}</h4><div class="gv-m${X.c.ok ? ' ok' : ''}"><i></i><span>${X.c.ok ? `Bugüne benzeyen ${X.c.ay} ay, ${X.c.d} ayrı dönem var` : 'Bugüne benzeyen yeterli dönem yok'}</span></div><div class="gv-m"><i></i><span>Beklentiler tutmazsa sonuç değişir; uzman tahminlerinin güven puanı düşük</span></div></div>
    <div class="yol-k">${yer} geneli fiyat endeksidir: beğendiğin dairenin fiyatı, pazarlık ve ihtiyacın bu hesapta yok. Yatırım tavsiyesi değildir.</div>`;
  const G = GC_EV[h], te = (q, a) => `<div class="nb-t"><span>${a}</span><b>%${q[0]}</b><span>${kyD(q[1])}</span><span>${kyD(q[3])}</span></div>`;
  const enf = `<p>Dört soru, her biri evet ya da hayır. 2015'ten beri her ay aynı dört soru soruldu ve sonra ne olduğuna bakıldı (${yer}).</p><div class="nb-t h"><span></span><span>12 ayda enflasyonu geçti</span><span>12 ay sonra</span><span>24 ay sonra</span></div>${te(G.iyi, '3-4 evet')}${te(G.orta, '2 evet')}${te(G.zayif, '0-1 evet')}<div class="yol-k">Son iki sütun, fiyatın enflasyondan arındırılmış ortanca değişimi. Normalde ayların %${G.n} kadarında fiyat 12 ay sonra enflasyonu geçti.</div>
    <div class="gv-k"><h4>Ne kadar güvenilir? ${gvIsaret(2)}</h4><div class="gv-m ok"><i></i><span>Sonuçlara bakmadan koyduğum sınavı iki bölgede ve iki yarı dönemde de geçti</span></div><div class="gv-m"><i></i><span>Örnek az: 3-4 evet denen yalnız ${G.iyi[5]} ayrı dönem var</span></div></div>`;
  const katl = (id, ad, oz, x) => `<details class="nb-dn evk-d" data-kat="${id}"${ACIK[id] ? ' open' : ''}><summary>${ad}<small>${oz}</small></summary><div>${x}</div></details>`, B = kyBozIc(C);
  return `<div class="card" id="evzaman">${kb('Ev için şimdi mi, sonra mı?', { i: bi('evzaman', 'Şimdi mi, sonra mı?', ic) })}
    <div class="evk-s">Paran nerede?</div><div class="seg gc-s evk-p" role="group" aria-label="Paran nerede?">${P.map((k) => `<button class="${k === v ? 'on' : ''}" aria-pressed="${k === v}" data-act="evPara" data-v="${k}">${EV_PARA[k][0]}</button>`).join('')}</div>
    <div class="ev-y"><span>Kira ödüyor musun?</span><div class="seg ev-2" role="group" aria-label="Kira ödüyor musun?">${[[1, 'Evet'], [0, 'Hayır']].map(([k, a]) => `<button class="${!!k === EV_K ? 'on' : ''}" aria-pressed="${!!k === EV_K}" data-act="evKira" data-v="${k}">${a}</button>`).join('')}</div></div>
    <div class="evk-s evk-a">${ebas}</div><p class="evk-k"><span>${yz(el)} elverişli</span>${ead === 'elverişli' ? '' : `<small>${ead}</small>`}</p><span class="ky-bzc evk-c" aria-hidden="true"><i style="left:${el.toFixed(1)}%"></i></span><p class="evk-n">${eac}</p>
    <div class="kutular evk-u">${say}</div>
    <div class="evk-s evk-a">${kre ? 'Krediyle almayıp beklersem?' : 'Beklersem?'}</div><p class="evk-k">${EV_SOZ[X.k]}${gvIsaret(lv)}</p>
    <p class="evk-n"><b class="evk-g">Beklemek ne zaman işe yarar?</b> ${sart}</p>
    <div class="evk-b" role="img" aria-label="bekleyen kazanır %${bek}, şimdi alan kazanır %${100 - bek}"><i style="width:${X.q.p.toFixed(1)}%"></i></div><div class="evk-e"><span><b>%${bek}</b>bekleyen kazanır</span><span><b>%${100 - bek}</b>şimdi alan kazanır</span></div>
    <div class="nb-a">Geçmişte ${olc} bunun ne sıklıkta olduğu (${X.q.ay} ay).${var_ ? ` Varsayım: ${var_}.` : ''}</div>
    <div class="nb-k">${benz}</div><p class="evk-n evk-o">${not}${kiraS}</p>
    ${katl('evkosul', 'Ev piyasası', `${H.p}/4 koşul uygun${o && o.p !== H.p ? `, geçen ay ${o.p}` : ''}`, `<div class="ev-b">${H.L.map(([q, s, a]) => `<span class="ev-m${q ? ' ok' : ''}"><i aria-hidden="true"></i><span>${s}<small>${a}</small></span><b>${q ? 'evet' : 'hayır'}</b></span>`).join('')}</div><button class="lnk" ${kt('evenf', 'Koşullar ve enflasyon', enf)}>Geçmişte enflasyonu geçti mi?</button>`)}${B ? katl('evboz', 'Neyi bozdurayım?', B.oz, `<div id="kyBoz">${B.ic}</div>`) : ''}</div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="evBolum"],[data-act="evPara"],[data-act="evKira"],[data-act="evKiraGit"]'); if (!b) return; const a = b.dataset.act;
  if (a === 'evBolum') { if (KY.ev === b.dataset.v) return; evBolum(b.dataset.v); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'evKiraGit') { evBolum('benim'); KY.ac.kira = true; store.set('kyAc', KY.ac, true); if (window.BM_CIZ) window.BM_CIZ(); const el = document.getElementById('kyKiraKart'); return el && el.scrollIntoView({ block: 'start' }); }
  if (a === 'evPara') { EV_P = b.dataset.v; store.set('evPara', EV_P, true); } else { EV_K = b.dataset.v === '1'; store.set('evKira', EV_K, true); }
  const C = kyBaglam(), el = document.getElementById('evzaman'); if (C && el) el.outerHTML = evAlKart(C); // yalnız kart yenilenir, sayfa yerinde kalır
});
