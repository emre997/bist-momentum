/* Piyasa › Öngörü: borsa, altın, konut ve dolar kartlarına dağılmış öngörüleri tek tabloda toplar; ikinci görünüm uzmanların tahminleridir (tahmin.js).
   Yeni hesap yok: rakamlar nabız kartlarıyla aynı yerden gelir. Hiçbiri kararı etkilemez. nabiz_ek.js, tahmin.js ve gecmisten.js'ten sonra yüklenir. */
'use strict';

let OT_G = store.get('otGor', 'ivme');
const OT_ORT = (a) => Math.round((a[0] + a[1]) / 2);
function otSatirlar() { // [{ id, soru, p:[3,6,12 ay], ara:[[en az, en çok]], n: normal 12 ay, gv, git, ic }]
  const O = nbOn(), t = D.gold && D.gold.today, C = kyBaglam(), L = []; if (!O.borsa || !O.borsa.ih) return L;
  const I = O.borsa.ih, b = I.sim.map((x, i) => nbIhAra(I, i));
  L.push({ id: 'borsa', soru: I.alt ? 'Hisse alımı açılır' : 'Borsa zayıflar', q: I.alt ? 'Hisse alımı açılır mı?' : 'Borsa zayıflar mı?', p: [b[1], b[2] && I.alt ? b[2] : null, null], n: null, gv: ['i63', 'i126'], git: ['#liste/nabiz'], gad: 'Piyasa nabzı', ne: I.alt ? `BIST100'ün 200 günlük ortalamasının (${num(I.sma)}) üstünde en az bir gün kapatma ihtimali. Sistem o zaman hisse almaya başlar.` : `BIST100'ün 200 günlük ortalamasının (${num(I.sma)}) altında en az bir gün kapatma ihtimali.` });
  if (t && t.ppf12 !== null && t.ret12m !== null) { const on = t.ret12m > t.ppf12, B = nbTab(NB_ALTIN, on ? 'onde' : 'geride'), h = B.mod === 'hepsi'; L.push({ id: 'altin', soru: "Altın PPF'yi geçer", q: "Altın PPF'yi geçer mi?", p: B.v.p.map((x) => [x, x]), n: B.N, gv: h ? [] : ['altin3', 'altin6', 'altin12'], git: ['#altin/nabiz'], gad: 'Altın nabzı', ne: `Altın 12 ayda PPF'nin ${on ? 'önündeyken' : 'gerisindeyken'}${h ? '' : ` ve ${nbSozD(B.mod)}`}, sonraki aylarda PPF'yi hangi sıklıkta geçti? 2001'den beri ${B.v.n[0]} ay, ${B.v.n[1]} ayrı dönem.` }); }
  if (O.konut && C && C.iT > 60 && C.mevcut.includes(KY.hedef)) { const k = KY.hedef, h = nbKonutHal(C, k, O.konut.kredi.seri), B = nbTab(NB_KONUT[k], h.hal), S = B.v, N = B.N; L.push({ id: 'konut', soru: `${k === 'tr' ? 'Türkiye' : 'İstanbul'} konut enflasyonu geçer`, q: 'Konut fiyatı enflasyonu geçer mi?', p: [null, [S.a[0], S.a[0]], [S.b[0], S.b[0]]], n: [null, N[0], N[1]], gv: B.mod === 'hepsi' ? [] : [`${k}6`, `${k}12`], git: ['#kiyas', 'evim'], gad: 'Konut nabzı', ne: `${B.yakin ? 'Fiyat enflasyonun gerisindeyken' : 'Fiyatın hızı ve kredi faizi bugünkü gibiyken'}${B.mod === 'hepsi' ? '' : ` ve ${nbSozD(B.mod)}`}, sonrasında ne oldu? 2010'dan beri ${S.n[0]} ay, ${S.n[1]} ayrı dönem.` }); }
  if (O.dolar && t && t.real) { const d = NB_DOLAR[t.real.real >= 0 ? 'arti' : 'eksi']; L.push({ id: 'dolar', soru: "Dolar PPF'yi geçer", q: "Dolar PPF'yi geçer mi?", p: d.map((x) => [x[0], x[1]]), n: null, nY: `normalde, 12 ayda ${NB_DOLAR.normal[2]}`, gv: ['dolar3', 'dolar6', 'dolar12'], git: ['#altin/dolar'], gad: 'Dolar nabzı', ne: `Faiz enflasyonun ${t.real.real >= 0 ? 'üstündeyken' : 'altındayken'} dolar sonraki aylarda PPF'yi hangi sıklıkta geçti? İki rakam: 2001'den ve 2010'dan beri.` }); }
  return L;
}
function otHucre(a) { if (!a) return '<span class="ot-h bos">–</span>'; const m = OT_ORT(a); return `<span class="ot-h" style="--p:${(m / 100).toFixed(2)}">${nbPay(a[0], a[1])}</span>`; }
function otTablo(L) {
  const v = ['3 ay', '6 ay', '12 ay'];
  return `<div class="ot-t h"><span></span>${v.map((x) => `<span>${x}</span>`).join('')}</div>${L.map((s) => { const g = s.gv.map(gvAl).filter(Boolean), lv = g.length ? gvGenel(g) : 0, G = gvBlok(s.gv, s.gv.map((k) => (/12$/.test(k) ? '12 ay' : /126$|6$/.test(k) ? '6 ay' : '3 ay')));
    const ic = `<p>${s.ne}</p>${s.p.map((a, i) => (a ? bks(`${v[i]} içinde`.replace(' içinde', s.id === 'borsa' ? ' içinde' : ' sonra'), nbPay(a[0], a[1]), '', s.n && s.n[i] ? `normalde %${s.n[i]}` : '') : '')).join('')}${s.nY ? `<div class="yol-k">${buyukHarf(s.nY)}.</div>` : ''}${G.ic}<a class="btn ghost sm" style="margin-top:12px" href="${s.git[0]}"${s.git[1] ? ` data-act="otNabiz" data-s="${s.git[1]}"` : ''}>${s.gad} kartına git</a>`;
    const son = s.n && s.n[2] ? `12 ayda normali %${s.n[2]}` : s.nY ? `12 ayda normali ${NB_DOLAR.normal[2]}` : ''; return `<button class="ot-t" ${kt('ot_' + s.id, s.q, ic)}><span><b>${s.soru}</b><small>${lv ? gvIsaret(lv) : ''}${son ? `<em>${son}</em>` : ''}</small></span>${s.p.map(otHucre).join('')}</button>`; }).join('')}`;
}
function otGorunum() { // tek cümle: borsanın kapısı ve öndeki varlık
  const O = nbOn().borsa, M = D.market, t = D.gold && D.gold.today; if (!O || !O.ih) return null; const p = nbOrta(O.ih, 1);
  const bir = O.ih.alt ? (p < 25 ? 'Önümüzdeki 3 ay bekleme dönemi görünüyor.' : p < 42 ? 'Önümüzdeki 3 ay büyük ihtimalle bekleme dönemi.' : p < 58 ? 'Önümüzdeki 3 ayda hisse alımının açılması yarı yarıya.' : 'Önümüzdeki 3 ayda hisse alımı açılabilir.') : (p < 42 ? 'Borsa güçlü, önümüzdeki 3 ayda böyle kalması olası.' : p < 58 ? 'Borsa güçlü ama önümüzdeki 3 ayda zayıflaması yarı yarıya.' : 'Borsa güçlü ama ortalamasına yakın, zayıflayabilir.');
  const on = t && t.ppf12 !== null && t.ret12m > t.ppf12, r = t && t.real, C = kyBaglam(), k = nbOn().konut && C && C.iT > 60 && C.mevcut.includes(KY.hedef) ? nbKonutHal(C, KY.hedef, nbOn().konut.kredi.seri) : null;
  const iki = [t && t.ppf12 !== null ? (on ? 'altın önde' : 'altın geride') : '', r ? (r.real >= 0 ? 'faiz enflasyonun üstünde' : 'faiz enflasyonun altında') : '', k ? `konut enflasyonun ${k.r3 > 0 ? 'önünde' : 'gerisinde'}` : ''].filter(Boolean).join(', ');
  return { bir, iki: `Borsa ${M.ok ? 'güçlü' : 'zayıf'}, ${iki}.` };
}
function otTetik() { // tabloyu ne değiştirir? [olay, sonuç, uzaklık]
  const O = nbOn(), M = D.market, T = D.gold && D.gold.trigger, t = D.gold && D.gold.today, r = t && t.real, C = kyBaglam(), L = [], uz = (x) => `%${nf(0).format(Math.abs(x))} uzakta`;
  L.push(M.ok ? [`BIST100 ${num(M.sma200)} altında kapatırsa`, 'yeni alım durur, ay sonunda hisseler satılır', uz((M.sma200 / M.xu100 - 1) * 100)] : [`BIST100 ${num(M.sma200)} üstünde kapatırsa`, 'hisse alımı açılır', uz((M.sma200 / M.xu100 - 1) * 100)]);
  if (T) L.push([`${kisaTarih(T.date)} günü gram altın ${num(T.need)} TL'nin ${T.side === 'giris' ? 'üstündeyse' : 'altındaysa'}`, T.side === 'giris' ? 'boştaki para altına geçer' : "boştaki para PPF'ye döner", uz(T.pct)]);
  if (r) L.push(r.real >= 0 ? ['Faiz enflasyonun altına inerse', 'boştaki para altına geçer', `${virgul(r.real, 1)} puan uzakta`] : ['Faiz enflasyonun üstüne çıkarsa', "PPF yeniden rakip olur", `${virgul(-r.real, 1)} puan uzakta`]);
  if (O.konut && C && C.iT > 60 && C.mevcut.includes(KY.hedef)) { const h = nbKonutHal(C, KY.hedef, O.konut.kredi.seri); L.push(h.r3 > 0 ? ['Konut fiyatı enflasyonun gerisine düşerse', 'ev tablosu zayıflar', `${virgul(h.r3, 1)} puan uzakta`] : ['Konut fiyatı enflasyonu geçmeye başlarsa', 'ev tablosu düzelir', `${virgul(-h.r3, 1)} puan uzakta`]); }
  const Q = typeof evFark === 'function' ? evFark() : null, Z = typeof DZ === 'function' ? DZ() : null;
  if (Q && Q.x > EV_FARK.esik) L.push(['Kredi faizinin enflasyona farkı 5 puanın altına inerse', 'ev fiyatı çoğu zaman enflasyonu geçer, beklemek pahalılaşır', `${virgul(Q.x - EV_FARK.esik, 1)} puan uzakta`]);
  if (Z && Z.hal === 'er') L.push(['Rezerv erirken Merkez Bankası parayı ucuzlatırsa', 'doların sıçrama riski artar', Z.uyari ? 'oldu' : Z.fon ? `şimdi ${dzE(Z.fon.v)}` : '']);
  return L;
}
function otDegisti() {
  const E = nbOn().gecen, O = nbOn(), L = [], t = D.gold && D.gold.today; if (!E) return ''; const b = E.borsa, a = E.altin, d = E.dolar;
  if (O.borsa && b) { L.push(nbHafta(O.borsa.p, b.p, 'BIST100')); if (b.ih && O.borsa.ih.alt === b.ih.alt) { const x = Math.round(nbOrta(b.ih, 1)), y = Math.round(nbOrta(O.borsa.ih, 1)); L.push([y - x, x === y ? `3 ayda ${O.borsa.ih.alt ? 'alım' : 'zayıflama'} ihtimali aynı: <b>%${y}</b>` : `3 ayda ${O.borsa.ih.alt ? 'alım' : 'zayıflama'} ihtimali: %${x} → <b>%${y}</b>`]); } else if (b.ih) L.push([O.borsa.ih.alt ? -1 : 1, `Borsa ortalamasının <b>${O.borsa.ih.alt ? 'altına indi' : 'üstüne çıktı'}</b>`]); }
  if (O.altin && a) { L.push(nbHafta(O.altin.p, a.p, 'Gram altın')); const g = E.gt; if (g && t && g.ppf12 !== null && t.ppf12 !== null) { const x = g.ret12m - g.ppf12, y = t.ret12m - t.ppf12; if (Math.abs(y - x) >= 1) L.push([y - x, `Altının PPF'ye farkı: ${nf(0).format(Math.abs(x))} → <b>${nf(0).format(Math.abs(y))} puan ${y > 0 ? 'önde' : 'geride'}</b>`]); } }
  if (O.dolar && d) L.push(nbHafta(O.dolar.p, d.p, 'Dolar', 2));
  return nbDegisti(nbBeri(E.t), L);
}
function otTuttu() {
  const K = nbOn().karne; if (!K || !K.b1) return ''; const s = (ad, k) => { const y = k && nbYuzde(k.g); return y === null || y === undefined || !k ? '' : bks(ad, `%${y}`, '', `${k.g[1]} haftanın ${k.g[0]} tanesi tuttu, beklenen %80`); }, I = K.ih && K.ih.alt63 && K.ih.alt63.g;
  const ic = `<p>Son 2 yılın her haftası için, yalnız o güne kadarki veriyle yeniden hesaplandı.</p>${s('BIST100, 1 ay sonraki aralık', K.b1)}${s('BIST100, 3 ay sonraki aralık', K.b3)}${s('Gram altın, 1 ay sonraki aralık', K.a1)}${I && I[2] >= 10 ? bks('Alım açılır mı, 3 ay', `%${I[0]} dendi, %${I[1]} oldu`, '', `${I[2]} hafta`) : ''}<div class="yol-k">Canlı kayıt ${kisaTarih(K.bas)} ${K.bas.slice(0, 4)} günü başladı; söylenen değiştirilmez. Konut ve doların ilk sonuçları 2027 içinde gelir.</div>`;
  return `<button class="nb-on nb-kr" ${kt('ottuttu', 'Öngörüler tuttu mu?', ic)}><span class="nb-s">Öngörüler tuttu mu?</span><span class="nb-a">Son 2 yılda 1 aylık aralıklar: BIST100 %${nbYuzde(K.b1.g)}, gram altın ${K.a1 ? `%${nbYuzde(K.a1.g)}` : '–'} tuttu. Beklenen %80.</span></button>`;
}
function otKart() {
  const L = otSatirlar(), G = otGorunum(), O = nbOn(); if (L.length < 2 || !G) return ''; const B = O.borsa, A = O.altin, se = D.harita && D.harita.bek;
  const nas = `<p>Borsa, altın, konut ve dolar kartlarındaki öngörülerin hepsi burada, yan yana.</p><p><b>Yüzdeler:</b> geçmişte bugünkü gibi dönemlerden sonra bunun ne sıklıkta olduğu. Kutu ne kadar parlaksa ihtimal o kadar yüksek. Yön ya da fiyat sözü değildir.</p><p><b>İşaret:</b> bu hesap geçmişte tuttu mu? Üç çubuk güvenilir, iki orta, bir zayıf.</p><p>Alım satım kuralların bu ekrana bakmaz. Yatırım tavsiyesi değildir.</p>`;
  const ar = [B && B.ar ? ['BIST100, 1 ay sonra', B.ar[0], B.p, 'b1'] : null, B && B.ar ? ['BIST100, 3 ay sonra', B.ar[1], B.p, 'b3'] : null, A && A.ar ? ['Gram altın, 1 ay sonra', A.ar, A.p, 'a1'] : null].filter(Boolean);
  const arS = ar.map(([ad, [a, u], p, k]) => { const lo = Math.min(a, p), hi = Math.max(u, p), y = (v) => (2 + (v - lo) / (hi - lo) * 96).toFixed(1), g = gvAl(k); return `<span class="nb-ar"><span>${ad} ${g ? gvIsaret(g.lv, false) : ''}</span><b>${nbYuv(a)} – ${nbYuv(u)}</b><i class="nb-iz"><i style="left:${y(a)}%;width:${(y(u) - y(a)).toFixed(1)}%"></i><u style="left:${y(p)}%"></u></i></span>`; }).join('');
  const sekt = se && se.u && se.u.length ? `<button class="ot-s" data-act="otSektor"><span>Öne geçmesi beklenen sektörler ${gvIsaret((se.gv || { lv: 1 }).lv, false)}</span><b>${se.u.map(([k]) => `<i>${GR_SEK[k][0]}</i>`).join('')}</b></button>` : '';
  return `<div class="card" id="ongoru">${kb('Önümüzdeki dönem', { i: bi('otnot', 'Öngörü tablosu', nas), sag: kisaTarih(D.dataDate) })}
    <div class="uc">${[['Görünüm', G.bir, 'ne'], ['Şimdi', G.iki, ''], ['Benim için ne demek?', anBorsa(), '']].map(([s, t, c]) => `<p${c ? ` class="${c}"` : ''}><b>${s}</b>${t}</p>`).join('')}</div>
    ${nbBolum('Ne kadar olası?')}${otTablo(L)}
    ${arS ? `${nbBolum('Fiyat nerede olabilir?')}<div class="ot-a">${arS}<div class="nb-a" style="margin-top:11px"><u class="nb-im"></u>kırmızı çizgi: şimdi</div></div>` : ''}${sekt}
    ${nbBolum('Tabloyu ne değiştirir?')}${otTetik().map(([a, s, u]) => `<div class="ot-e"><span><b>${a}</b><small>${s}</small></span><em>${u}</em></div>`).join('')}
    ${otDegisti()}${otTuttu()}</div>`;
}
function ongoruEkrani() { // iki görünüm tek sekmede: kendi hesabımız ve uzmanların tahmini
  const alt = (location.hash || '').split('/')[1], iv = otKart(), uz = typeof beklentiEkrani === 'function' ? beklentiEkrani() : ''; if (alt === 'beklenti' || alt === 'ongoru') OT_G = alt === 'beklenti' ? 'uzman' : 'ivme';
  const g = !iv ? 'uzman' : !uz ? 'ivme' : OT_G; if (!iv && !uz) return '';
  return `${iv && uz ? `<div class="seg ky-seg2" data-bolum role="group" aria-label="Öngörü kaynağı">${[['ivme', "İvme'nin hesabı"], ['uzman', 'Uzmanların tahmini']].map(([k, a]) => `<button class="${k === g ? 'on' : ''}" aria-pressed="${k === g}" data-act="otGor" data-v="${k}">${a}</button>`).join('')}</div>` : ''}${g === 'ivme' ? iv : uz}`;
}
const otVar = () => !!((D && D.nabiz && D.nabiz.on && D.nabiz.on.borsa) || (typeof THV === 'function' && THV()));
function otOzet() { // Bugün › Piyasa nabzı kartının ilk satırı
  const G = otGorunum(); return G ? `<button class="ot-c" data-act="otGit"><b>${G.bir}</b></button>` : '';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act^="ot"]'); if (!b) return; const a = b.dataset.act;
  if (a === 'otGor') { OT_G = b.dataset.v; store.set('otGor', OT_G, true); if ((location.hash || '').includes('/')) history.replaceState(history.state, '', '#liste'); ciz(); window.scrollTo(0, 0); }
  else if (a === 'otGit') location.hash = '#liste/ongoru';
  else if (a === 'otSektor') { grBolum('sek'); location.hash = '#liste/grafik'; }
  else if (a === 'otNabiz') { KY.sekme = b.dataset.s; store.set('kySekme', KY.sekme, true); evBolum('fiyat'); } // bağlantı ekranı açar, burada yalnız doğru sekme seçilir
});
