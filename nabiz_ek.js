/* Nabız kartlarının ekleri: ne değişti, öngörü karnesi, şöyle olursa, Bugün özeti, ortak cetvel ve dolar nabzı.
   Hiçbiri kararı etkilemez. nabiz.js'ten sonra yüklenir; veri: data.json → nabiz.on (motor: ongoru.py), kayıtlar karne.json. */
'use strict';

/* ---------- ne değişti ---------- */
function nbDegisti(baslik, liste) { // liste: [[yön (1, -1, 0), yazı]]
  const L = liste.filter(Boolean).slice(0, 4);
  return `<div class="nb-fk"><em>${baslik}</em>${L.length ? L.map(([y, t]) => `<div><i class="${y > 0 ? 'y' : y < 0 ? 'a' : 'd'}"></i><span>${t}</span></div>`).join('') : '<div><i class="d"></i><span>Belirgin bir değişiklik yok.</span></div>'}</div>`;
}
const nbBeri = (t) => { const ay = AYLAR[Number(t.slice(5, 7)) - 1]; return `${Number(t.slice(8))} ${ay}'${/[fstkçşhp]$/i.test(ay) ? (/[eiöü][^aıoueiöü]*$/i.test(ay) ? 'ten' : 'tan') : (/[eiöü][^aıoueiöü]*$/i.test(ay) ? 'den' : 'dan')} beri`; };
const nbYon3 = (x, e) => x >= e ? 1 : x <= -e ? -1 : 0, NB_YON = { 1: 'yükseliyor', 0: 'yatay', '-1': 'düşüyor' };
const nbDon = (ad, a, b, sozler) => a === b ? null : [b > a ? 1 : -1, `${ad}: ${sozler[a]} → <b>${sozler[b]}</b>`];
const nbIhAra = (I, i) => I.sik ? [Math.min(I.sim[i], I.sik[i]), Math.max(I.sim[i], I.sik[i])] : [I.sim[i], I.sim[i]], nbOrta = (I, i) => { const p = nbIhAra(I, i); return (p[0] + p[1]) / 2; };
const nbHafta = (simdi, once, birim = '', d = 0) => { const y = (simdi / once - 1) * 100; return [y > 0.05 ? 1 : y < -0.05 ? -1 : 0, `${birim}: ${num(simdi, d)}, haftada <b>${nbIsaretli(y, 1)}</b>`]; };
function nbBorsaDegisti(O) {
  const E = nbOn().gecen, e = E && E.borsa, G = D.nabiz.gen; if (!e || !e.ih) return '';
  const L = [nbHafta(O.p, e.p, 'BIST100')];
  if (O.ih.alt !== e.ih.alt) L.push([O.ih.alt ? -1 : 1, `Borsa ortalamasının <b>${O.ih.alt ? 'altına indi' : 'üstüne çıktı'}</b>`]);
  else { const f = nbOrta(O.ih, 1) - nbOrta(e.ih, 1); if (Math.abs(f) >= 1) L.push([f, `${O.ih.alt ? '3 ayda alım ihtimali' : '3 ayda ortalamanın altına inme ihtimali'}: %${Math.round(nbOrta(e.ih, 1))} → <b>%${Math.round(nbOrta(O.ih, 1))}</b>`]); }
  if (G && G.seriK && G.seriK.length > 1) { const o = G.seriK[G.seriK.length - 2], f = G.kisa - o; if (Math.abs(f) >= 2) L.push([f, `Yükselen hisse: %${o} → <b>%${nf(0).format(G.kisa)}</b>`]); }
  if (O.faiz && e.faiz) L.push(nbDon('Faiz', nbYon3(e.faiz.v - e.faiz.once, 1), nbYon3(O.faiz.v - O.faiz.once, 1), NB_YON));
  if (O.oyn && e.oyn) L.push(nbDon('Dalgalanma', e.oyn.yz >= 50 ? 1 : 0, O.oyn.yz >= 50 ? 1 : 0, ['sakin', 'sert']));
  return nbDegisti(nbBeri(E.t), L);
}
function nbAltinDegisti(O, t) {
  const E = nbOn().gecen, e = E && E.altin; if (!e) return ''; const g = E.gt, L = [nbHafta(O.p, e.p, 'Gram altın')];
  if (g && g.ppf12 !== null && g.ret12m !== null) {
    const a = g.ret12m - g.ppf12, b = t.ret12m - t.ppf12;
    if (a > 0 !== b > 0) L.push([b > 0 ? 1 : -1, `Altın PPF'nin <b>${b > 0 ? 'önüne geçti' : 'gerisine düştü'}</b>`]); else if (Math.abs(b - a) >= 1) L.push([b - a, `PPF ile fark: ${nf(0).format(Math.abs(a))} → <b>${nf(0).format(Math.abs(b))} puan ${b > 0 ? 'önde' : 'geride'}</b>`]);
  }
  if (O.ih && e.ih && Math.abs(O.ih[2] - e.ih[2]) >= 1) L.push([O.ih[2] - e.ih[2], `12 ayda altına geçiş ihtimali: ${nbPay(e.ih[2])} → <b>${nbPay(O.ih[2])}</b>`]);
  if (O.us && e.us) L.push(nbDon('ABD faizi', nbYon3(e.us.v - e.us.once, .25), nbYon3(O.us.v - O.us.once, .25), NB_YON));
  if (O.dxy && e.dxy) L.push(nbDon('Dolar endeksi', nbYon3((e.dxy.v / e.dxy.once - 1) * 100, 1), nbYon3((O.dxy.v / O.dxy.once - 1) * 100, 1), NB_YON));
  return nbDegisti(nbBeri(E.t), L);
}
const NB_HAL = { iyi: 'iyi', orta: 'orta', kotu: 'zayıf' };
function nbKonutHal(C, k, kr, geri = 0) { // geri: kaç ay önceki veriyle
  const T = C.iT - geri, n = kr.length - geri, r3 = nbHiz3(C, k, T), f = kr[n - 1] - kr[n - 7]; // hız, ocak etkisi ayıklanmış enflasyona göre
  return { r3, f, kr: kr[n - 1], hal: r3 > 0 ? 'iyi' : f >= 1 ? 'kotu' : 'orta' };
}
function nbKonutDegisti(C, k, kr) {
  const s = nbKonutHal(C, k, kr), o = nbKonutHal(C, k, kr, 1), kat = { kotu: 0, orta: 1, iyi: 2 }, L = [];
  L.push(s.hal === o.hal ? [0, `Tablo aynı: <b>${NB_HAL[s.hal]}</b>`] : [kat[s.hal] - kat[o.hal], `Tablo: ${NB_HAL[o.hal]} → <b>${NB_HAL[s.hal]}</b>`]);
  if (Math.abs(s.r3 - o.r3) >= .1) L.push([s.r3 - o.r3, `3 aylık hız, enflasyona göre: ${nbIsaretli(o.r3, 1)} → <b>${nbIsaretli(s.r3, 1)}</b>`]);
  if (Math.abs(s.kr - o.kr) >= .1) L.push([s.kr - o.kr, `Kredi faizi: %${nf(1).format(o.kr)} → <b>%${nf(1).format(s.kr)}</b>`]);
  return nbDegisti('Bir önceki aya göre', L);
}

/* ---------- öngörü karnesi ---------- */
const nbYuzde = (a) => a[1] ? Math.round(a[0] / a[1] * 100) : null;
function nbBant(k, ad) { // her hafta söylenen aralık (hedef gününe çizilir) ve o gün gerçekleşen değer
  const n = k.lo.length, W = 300, H = 120, h = [...k.lo, ...k.hi, ...k.v.filter((x) => x !== null)], lo = Math.min(...h) * .985, hi = Math.max(...h) * 1.015, X = (i) => (i / (n - 1) * (W - 4) + 2).toFixed(1), Y = (v) => (H - (v - lo) / (hi - lo) * H).toFixed(1);
  const v = k.v.map((x, i) => x === null ? null : `${X(i)},${Y(x)}`).filter(Boolean), sonI = k.v.reduce((p, x, i) => x === null ? p : i, 0);
  return `<svg class="nb-svg" viewBox="0 0 ${W} ${H + 15}" width="100%" role="img" aria-label="${ad}: söylenen aralık ve gerçekleşen"><polygon points="${k.lo.map((x, i) => `${X(i)},${Y(x)}`).join(' ')} ${k.hi.map((x, i) => `${X(i)},${Y(x)}`).reverse().join(' ')}" style="fill:var(--gold)" opacity=".2"/>
    <line x1="${X(sonI)}" x2="${X(sonI)}" y1="0" y2="${H}" style="stroke:var(--mut)" stroke-dasharray="2 3"/><polyline points="${v.join(' ')}" fill="none" style="stroke:var(--txt)" stroke-width="2" stroke-linejoin="round"/>
    ${k.ok.map((o, i) => o === 0 ? `<circle cx="${X(i)}" cy="${Y(k.v[i])}" r="2.6" style="fill:var(--dn)"/>` : '').join('')}<text x="0" y="${H + 13}" class="eks">1 yıl önce</text><text x="${W}" y="${H + 13}" text-anchor="end" class="eks">önümüzdeki ay</text></svg>
    <div class="nb-l"><span><i style="background:var(--gold);opacity:.45"></i>1 ay önce söylenen aralık</span><span><i style="background:var(--txt)"></i>gerçekleşen</span><span><i style="background:var(--dn);border-radius:50%"></i>tutmadı</span></div>`;
}
const nbSerit = (ok) => `<span class="nb-sr" aria-hidden="true">${ok.map((o) => `<i class="${o === null ? 'b' : o ? 't' : 'h'}"></i>`).join('')}</span>`;
const nbCanli = (c, ilk) => c[1] ? `Canlı: ${c[1]} aralığın ${c[0]} tanesi tuttu` : `Canlı kayıt başladı, ilk sonuç ${ilk}`;
function nbVade(t, ay) { const d = parseIso(t); d.setMonth(d.getMonth() + ay); return `${AYLAR[d.getMonth()].toLowerCase()}${d.getFullYear() === Number(D.dataDate.slice(0, 4)) ? '' : ' ' + d.getFullYear()}`; }
function nbKayitlar(ad, soru) { // aylık kayıtlar: söylenen oran ve sonuç
  const R = ((nbOn().karne || {}).ay || {})[ad] || []; if (!R.length) return '';
  const vade = (m, h) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + h; return `${AYLAR[t % 12].toLowerCase()} ${Math.floor(t / 12)}`; };
  return `<h4>Canlı kayıtlar</h4>${R.slice(-9).reverse().map(([m, h, p, ok]) => bks(`${h} ayda ${soru}`, ok === null ? 'bekliyor' : ok ? 'geçti' : 'geçmedi', ok === null ? '' : ok ? 'up' : 'dn', `${kyAy(m)} verisiyle %${p} dendi; sonuç ${vade(m, h)} verisiyle`)).join('')}`;
}
function nbKarneBorsa() {
  const K = nbOn().karne; if (!K || !K.b1) return ''; const g = K.b1.g, y = nbYuzde(g), I = K.ih || {}, ad = { 21: '1 ay', 63: '3 ay', 126: '6 ay' };
  const ihs = ['alt', 'ust'].map((q) => { const s = [21, 63, 126].filter((h) => I[q + h] && I[q + h].g && I[q + h].g[2] >= 10).map((h) => { const x = I[q + h].g; return bks(`${ad[h]} içinde`, `%${x[0]} dendi, %${x[1]} oldu`, '', `${x[2]} hafta`); }).join(''); return s ? `<h4>${q === 'alt' ? 'Alım açılır mı? (borsa zayıfken)' : 'Ortalamanın altına iner mi? (borsa güçlüyken)'}</h4>${s}` : ''; }).join('');
  const c = [21, 63, 126].map((h) => ['alt', 'ust'].map((q) => I[q + h] && I[q + h].c ? bks(`Canlı, ${ad[h]}`, `%${I[q + h].c[0]} dendi, %${I[q + h].c[1]} oldu`, '', `${I[q + h].c[2]} hafta`) : '').join('')).join('');
  return nbKarneSatir('kBorsa', y, K.b1, nbCanli(K.b1.c, `${nbVade(K.bas, 1)} sonunda`), `${nbBant(K.b1, 'BIST100')}
    <h4>Aralıklar, son 2 yıl</h4>${bks('1 ay sonraki aralık', `%${y}`, '', `${g[1]} haftanın ${g[0]} tanesi tuttu, beklenen %80`)}${bks('3 ay sonraki aralık', `%${nbYuzde(K.b3.g)}`, '', `${K.b3.g[1]} haftanın ${K.b3.g[0]} tanesi tuttu, beklenen %80`)}${ihs}${c}${NB_KARNE_NOT(K)}`);
}
function nbKarneAltin() {
  const K = nbOn().karne; if (!K || !K.a1) return ''; const g = K.a1.g, y = nbYuzde(g);
  return nbKarneSatir('kAltin', y, K.a1, nbCanli(K.a1.c, `${nbVade(K.bas, 1)} sonunda`), `${nbBant(K.a1, 'Gram altın')}
    <h4>Aralık, son 2 yıl</h4>${bks('1 ay sonraki aralık', `%${y}`, '', `${g[1]} haftanın ${g[0]} tanesi tuttu, beklenen %80`)}${y < 75 ? '<div class="yol-k">Son 2 yılda beklenenden az tuttu: altın bu dönemde alışılmıştan sert hareket etti. Aralığı biraz daha geniş düşün.</div>' : ''}${nbKayitlar('altin', "altın PPF'yi geçer mi?")}${NB_KARNE_NOT(K)}`);
}
const NB_KARNE_NOT = (K) => `<div class="yol-k"><b>Geriye dönük:</b> son 2 yılın her haftası için, yalnız o güne kadarki veriyle yeniden hesaplandı. <b>Canlı:</b> ${kisaTarih(K.bas)} ${K.bas.slice(0, 4)} gününden beri her hafta kaydedilen gerçek tahminler; kayıt sonradan değiştirilmez. Haftalar birbirine çok benzer, tek tek bağımsız deneme sayma.</div>`;
function nbKarneSatir(id, y, k, alt, ic) {
  return `<button class="nb-on nb-kr" ${kt('nb_' + id, 'Tahminler tutuyor mu?', ic)}><span class="nb-s">Tahminler tutuyor mu?</span><span class="nb-ks"><b>%${y}</b><small>1 aylık aralık, son 2 yıl</small></span>${nbSerit(k.ok.slice(-30))}<span class="nb-a">${alt}</span></button>`;
}
function nbKarneAylik(id, ad, soru, ek = '') { // konut ve dolar: yalnız canlı kayıt
  const K = nbOn().karne, R = K && K.ay && K.ay[ad]; if (!R || !R.length) return '';
  const S = R.filter((x) => x[3] !== null), ilk = R.find((x) => x[3] === null), t = ilk ? Number(ilk[0].slice(0, 4)) * 12 + Number(ilk[0].slice(5)) - 1 + ilk[1] : 0;
  const alt = S.length ? `${S.length} kaydın sonucu belli, ${S.filter((x) => x[3]).length} tanesinde geçti` : `Canlı kayıt başladı, ilk sonuç ${AYLAR[t % 12].toLowerCase()} ${Math.floor(t / 12)} verisiyle`;
  return `<button class="nb-on nb-kr" ${kt('nb_' + id, 'Tahminler tutuyor mu?', `<p>Her ay söylenen oran kaydedilir, süresi dolunca sonucu yazılır.</p>${nbKayitlar(ad, soru)}${ek}<div class="yol-k">Kayıt ${kisaTarih(K.bas)} ${K.bas.slice(0, 4)} günü başladı ve sonradan değiştirilmez. Tek bir sonuç oranı doğrulamaz ya da çürütmez: %20 denen şeyin 5 seferde 1 olması beklenir.</div>`)}><span class="nb-s">Tahminler tutuyor mu?</span><span class="nb-a">${alt}</span></button>`;
}

/* ---------- şöyle olursa ---------- */
const NS = {}; // sürgülerin anlık yerleri (kaydedilmez)
const nbAc = (id, ic) => `<details class="nb-dn" data-kat="${id}"${ACIK[id] ? ' open' : ''}><summary>Şöyle olursa?</summary><div>${ic}</div></details>`;
const nbSurgu = (id, ad, lo, hi, adim, v, yazi) => `<label class="nb-su"><span>${ad}</span><b data-nsv="${id}">${yazi}</b><input type="range" min="${lo}" max="${hi}" step="${adim}" value="${v}" data-ns="${id}" aria-label="${ad}"></label>`;
function nbAra(x, X, T, son) { // tabloda ara değer; null: şart zaten sağlanmış
  if (x <= X[0]) return T[0]; for (let i = 1; i < X.length; i++) if (x <= X[i]) { const a = T[i - 1], b = T[i] || son, k = (x - X[i - 1]) / (X[i] - X[i - 1]); return a === null ? null : a.map((v, j) => v + (b[j] - v) * k); } return T[T.length - 1];
}
const nbUc = (p, ad) => `<span class="nb-ih" style="grid-template-columns:repeat(${p.length},minmax(0,1fr))">${p.map((x, i) => `<span><b>${x < 1 ? "%1'den az" : '%' + Math.round(x)}</b><small>${ad[i]}</small><i class="nb-iz"><i style="left:0;width:${Math.max(1.5, x)}%"></i></i></span>`).join('')}</span>`;
function nsBorsa(x) {
  const O = nbOn().borsa, S = O.ih.sen, sma = O.ih.sma + (x - O.p) / 200, y = (x / O.p - 1) * 100;
  if (x >= sma) return `<p class="nb-so"><b>Alım açılır.</b> BIST100 ${num(sma)} olan ortalamasının üstünde olurdu.</p>`;
  return `${nbUc(nbAra(x, S.x, S.t, [100, 100, 100]), ['1 ay içinde', '3 ay içinde', '6 ay içinde'])}<p class="nb-so">Alımın açılma ihtimali. ${Math.abs(y) < .5 ? 'Bugünkü seviye.' : `Bugüne göre ${nbIsaretli(y)}.`} Ortalamaya kalan: %${nf(0).format((sma / x - 1) * 100)}.</p>`;
}
function nbSenBorsa(O) {
  const S = O.ih && O.ih.sen; if (!S || !O.ih.alt) return ''; const v = NS.b || Math.round(O.p / 50) * 50;
  return nbAc('senBorsa', `${nbSurgu('b', 'BIST100', Math.ceil(S.x[0] / 50) * 50, Math.floor(S.x[S.x.length - 1] / 50) * 50, 50, v, num(v))}<div data-nso="b">${nsBorsa(v)}</div><div class="note">Yalnız benzetim hesabıdır; üstteki kart geçmiş sıklığı da kattığı için biraz farklı olabilir.</div>`);
}
function nsAltin(x) {
  const O = nbOn().altin, p = nbAra(x, O.sen.x, O.sen.t, [100, 100, 100]), y = (x / O.p - 1) * 100;
  return `${nbUc(p, ['3 ay içinde', '6 ay içinde', '12 ay içinde'])}<p class="nb-so">Boştaki paranın altına geçme ihtimali. ${Math.abs(y) < .5 ? 'Bugünkü fiyat.' : `Bugüne göre ${nbIsaretli(y)}.`}</p>`;
}
function nbSenAltin(O) {
  if (!O.sen || !O.ih) return ''; const v = NS.a || Math.round(O.p / 50) * 50;
  return nbAc('senAltin', `${nbSurgu('a', 'Gram altın', Math.ceil(O.sen.x[0] / 50) * 50, Math.floor(O.sen.x[O.sen.x.length - 1] / 50) * 50, 50, v, `${num(v)} TL`)}<div data-nso="a">${nsAltin(v)}</div><div class="note">Fiyat bugün birden o seviyeye gelseydi ne olurdu? PPF'nin bugünkü hızla sürdüğü varsayılır.</div>`);
}
function nsKonut() { // 3 ay sonrası: kredi faizi ve aylık fiyat artışı senin, enflasyon son 3 ayın hızı
  const C = kyBaglam(), k = KY.hedef, kr = nbOn().konut.kredi.seri, n = kr.length, T = C.iT, B = gcSeri(C), i0 = T + B.ay.length - (C.iT + 1), F = B.S.tufe, enf = (Math.exp((Math.log(F[i0] / F[i0 - 3]) - nbMevsim(F, i0) - nbMevsim(F, i0 - 1) - nbMevsim(F, i0 - 2)) / 3) - 1) * 100; // ocak etkisi ayıklanmış hız
  const iyi = NS.kp > enf, f = NS.kf - kr[n - 4], hal = iyi ? 'iyi' : f >= 1 ? 'kotu' : 'orta', TB = nbTab(NB_KONUT[k], hal), S = TB.v, N = TB.N, i = (y) => { const q = y / 1200; return (1 - Math.pow(1 + q, -120)) / q; }, bug = nbOn().konut.kredi.hafta ? nbOn().konut.kredi.hafta.v : kr[n - 1], kat = (i(NS.kf) / i(bug) - 1) * 100;
  return `<p class="nb-so"><b>3 ay sonra tablo ${NB_HAL[hal]} olur.</b> Fiyat enflasyonun (ayda %${nf(1).format(enf)}) ${iyi ? 'önünde' : 'gerisinde'}, kredi faizi 6 ay öncesine göre ${f >= 1 ? 'yüksek' : f <= -1 ? 'düşük' : 'aynı yerde'}.</p>
    <span class="nb-ih" style="grid-template-columns:repeat(2,minmax(0,1fr))">${[['sonraki 6 ayda', S.a[0], N[0]], ['sonraki 12 ayda', S.b[0], N[1]]].map(([ad, p, q]) => `<span><b>%${p}</b><small>${ad}</small><i class="nb-iz"><i style="left:0;width:${p}%"></i><u style="left:${q}%"></u></i></span>`).join('')}</span>
    <p class="nb-so"><u class="nb-im"></u>Böyle dönemlerde fiyatın enflasyonu geçme sıklığı; normalde %${N[0]}.${Math.abs(kat) >= 1 ? ` Aynı taksitle bugüne göre %${nf(0).format(Math.abs(kat))} daha ${kat > 0 ? 'çok' : 'az'} kredi çekilir (10 yıl).` : ''}</p>`;
}
function nbSenKonut(C, k, kr) {
  const P = C.K.s[k], T = C.iT, hf = nbOn().konut.kredi.hafta; if (NS.k !== k) { NS.k = k; NS.kp = Math.round((Math.pow(P[T] / P[T - 3], 1 / 3) - 1) * 1000) / 10; NS.kf = NS.kf || Math.round((hf ? hf.v : kr[kr.length - 1]) * 2) / 2; }
  return nbAc('senKonut', `${nbSurgu('kf', 'Kredi faizi, yıllık', 15, 60, .5, NS.kf, `%${nf(1).format(NS.kf)}`)}${nbSurgu('kp', 'Konut fiyatı artışı, aylık', -1, 6, .1, NS.kp, `%${nf(1).format(NS.kp)}`)}<div data-nso="k">${nsKonut()}</div>`);
}
document.addEventListener('input', (e) => {
  const q = e.target.dataset && e.target.dataset.ns; if (!q) return; const v = Number(e.target.value); NS[q] = v;
  const y = document.querySelector(`[data-nsv="${q}"]`), o = document.querySelector(`[data-nso="${q[0]}"]`); if (y) y.textContent = q === 'b' ? num(v) : q === 'a' ? `${num(v)} TL` : `%${nf(1).format(v)}`;
  if (o) o.innerHTML = q === 'b' ? nsBorsa(v) : q === 'a' ? nsAltin(v) : nsKonut();
});

/* ---------- dolar nabzı (Altın ekranı) ---------- */
const NB_DOLAR = { arti: [[29, 41], [29, 49], [29, 58]], eksi: [[50, 53], [58, 61], [64, 69]], normal: ['%41–50', '%45–58', '%49–67'] }; // sonraki 3/6/12 ayda PPF'yi geçme: 2001'den ve 2010'dan beri (EK 47)
Object.assign(NB_KANIT, { dReel: 1, dPpf: 1 });
Object.assign(NB_GECMIS, {
  dReel: '<b>Biraz.</b> 2001\'den beri faiz enflasyonun altındayken dolar sonraki 12 ayda PPF\'yi %64, üstündeyken %29 oranında geçti. Koyduğum ölçütü geçiyor ama yalnız 2010 sonrasında fark küçülüyor: %69 ve %58. Haziran 2023\'ten beri ise dolar 12 ayda PPF\'yi hiç geçmedi (30 ay). Bu yüzden «biraz» diyorum.',
  dPpf: '<b>Biraz.</b> Dolar 6 ayda PPF\'yi geçtiyse sonraki 12 ayda da %59, geçmediyse %37 oranında geçti. Dönemin ilk yarısında bu fark yoktu.',
  dDxy: '<b>Hayır.</b> Doların dünyada güçlenmesi sonraki aylarda dolar/TL\'nin PPF\'yi geçip geçmediğini ayırmadı (12 ayda %50 ve %47).',
  dUcuz: '<b>Ölçmeye yetmiyor.</b> Doların ucuz ya da pahalı olduğu yalnız birkaç ayrı dönem var; hüküm verilmez.'
});
function dolarNabzi() {
  const O = nbOn().dolar, G = D && D.gold && D.gold.today, R = G && G.real, dx = (nbOn().altin || {}).dxy; if (!O || !R) return '';
  const arti = R.real >= 0, onde = O.y6 > O.ppf6, p = NB_DOLAR[arti ? 'arti' : 'eksi'], c3 = ['3 ay', '6 ay', '12 ay'], h = [], E = nbOn().gecen, e = E && E.dolar, L = [];
  if (e) { L.push(nbHafta(O.p, e.p, 'Dolar', 2)); if (E.gt && E.gt.real && Math.abs(R.real - E.gt.real.real) >= .5) L.push([R.real - E.gt.real.real, `Faizin enflasyona farkı: ${nf(1).format(E.gt.real.real)} → <b>${nf(1).format(R.real)} puan</b>`]); }
  const gec = nbIhtimal('dGec', "Dolar PPF'yi geçer mi?", c3.map((x, i) => [`${x}da`, p[i][0], p[i][1]]), `normalde 12 ayda ${NB_DOLAR.normal[2]}. İki rakam: 2001'den ve 2010'dan beri`,
    `<p>Faiz enflasyonun ${arti ? 'üstündeyken' : 'altındayken'} dolar sonraki aylarda PPF'yi hangi sıklıkta geçti?</p>${c3.map((x, i) => bks(`${x} sonra`, `%${p[i][0]} – %${p[i][1]}`, '', `normalde ${NB_DOLAR.normal[i]}`)).join('')}<div class="yol-k">Küçük rakam 2001'den, büyük rakam 2010'dan beri. 2010 öncesinin PPF getirisi gecelik faizden tahmindir. İki dönem farklı sonuç verdiği için ikisini de gösteriyorum.</div>${arti ? '<div class="yol-k">Haziran 2023\'ten beri, yani bugünkü düzende dolar sonraki 12 ayda PPF\'yi hiç geçmedi (30 ay). Tek bir dönemdir; Merkez Bankası rezervi erir ve para ucuzlatılırsa değişebilir.</div>' : ''}`, ['dolar3', 'dolar6', 'dolar12']);
  const S = O.sic || [], son = S[S.length - 1];
  const sic = S.length ? `<button class="nb-on" ${kt('nb_dSic', 'Sıçrama riski', `<p>Dolar/TL'nin 1 ayda %10'dan çok yükseldiği dönemler:</p>${S.slice().reverse().map(([t, y]) => bks(kyAy(t), `+%${y}`)).join('')}<div class="yol-k">12 sıçramanın 5'i faiz enflasyonun üstündeyken geldi; yüksek faiz riski azaltır ama kaldırmaz.</div><div class="yol-k"><b>Neden aralık yok?</b> Borsa ve altındaki aralık hesabını dolarda da denedim, tutmadı: 10 aralığın 7'si. Taşmaların çoğu yukarı, en büyüğü 33 puan (Kasım 2021). Sakin giden kur birden sıçradığı için sakin görünen bir aralık yanıltır.</div>`)}><span class="nb-s">Sıçrama riski</span><span class="nb-ks"><b>${S.length} kez</b><small>${O.sicYil} yılda, 1 ayda %10'dan çok</small></span><span class="nb-a">Son: ${kyAy(son[0])}, +%${son[1]}. Kur uzun süre sakin gidip birden sıçrayabilir.</span></button>` : '';
  h.push(nbSatir('dReel', 'Faiz enflasyonu geçiyor mu?', arti ? 'Geçiyor' : 'Geçmiyor', arti ? 'dn' : 'up', `PPF faizi %${nf(0).format(R.rate)}, enflasyon %${nf(0).format(R.infl12)}`, `${bks('PPF faizi', `%${virgul(R.rate, 1)}`)}${bks('Enflasyon, 12 ay', `%${virgul(R.infl12, 1)}`)}${bks('Fark', `${arti ? '+' : '−'}${virgul(Math.abs(R.real), 1)} puan`, arti ? 'up' : 'dn')}<div class="yol-k">Faiz enflasyonun üstündeyken TL'de durmak kazandırır, dolara talep azalır.</div>`, grMini(D.nabiz.faiz && D.nabiz.faiz.seri && D.nabiz.faiz.seri.length > 5 ? D.nabiz.faiz.seri : null)));
  h.push(nbSatir('dPpf', "Dolar PPF'nin önünde mi?", onde ? 'Önde' : 'Geride', onde ? 'up' : 'dn', `6 ayda dolar ${nbIsaretli(O.y6)}, PPF ${nbIsaretli(O.ppf6)}`, `${nbCizgi([{ a: O.seri, renk: 'var(--txt)' }], 'Dolar/TL, son 1 yıl', '1 yıl önce', 'bugün')}${bks('Son 6 ay', nbIsaretli(O.y6, 1), '', `PPF ${nbIsaretli(O.ppf6, 1)}`)}${bks('Son 12 ay', nbIsaretli(O.y12, 1), '', G.ppf12 !== null ? `PPF ${nbIsaretli(G.ppf12, 1)}` : '')}`, grMini(O.seri)));
  if (dx) { const df = (dx.v / dx.once - 1) * 100; h.push(nbSatir('dDxy', 'Dolar dünyada güçleniyor mu?', df >= 1 ? 'Güçleniyor' : df <= -1 ? 'Zayıflıyor' : 'Yatay', '', `dolar endeksi 6 ayda ${nbIsaretli(df, 1)}`, `${nbCizgi([{ a: dx.seri, renk: 'var(--txt)' }], 'Dolar endeksi, son 1 yıl', '1 yıl önce', 'bugün')}<div class="yol-k">Doların 6 büyük para birimine karşı değeri: ${virgul(dx.v, 1)}.</div>`, grMini(dx.seri))); }
  if (O.reel) h.push(nbSatir('dUcuz', 'Dolar ucuz mu?', O.reel.yz <= 25 ? 'Ucuz' : O.reel.yz >= 75 ? 'Pahalı' : 'Orta', '', `enflasyona göre zirvesinin %${Math.abs(O.reel.dus)} altında`, `${nbCizgi([{ a: O.reel.seri, renk: 'var(--txt)' }], 'Dolar/TL, iki ülkenin enflasyonundan arındırılmış', kyAy(O.reel.bas), 'bugün')}<div class="yol-k">Kur, Türkiye ve ABD enflasyonunun farkından arındırılınca ${kyAy(O.reel.zirve)} zirvesinin %${Math.abs(O.reel.dus)} altında. ${O.reel.bas.slice(0, 4)}'dan beri ayların %${O.reel.yz} kadarında bundan ucuzdu.</div>`, grMini(O.reel.seri.slice(-40))));
  return `<div class="card" id="dolarnabiz">${kb('Dolar nabzı', { i: bi('dnabiznot', 'Dolar nabzı', NB_NOT('Dolar/TL\'nin')), sag: `${num(O.p, 2)} TL` })}${ucSatir(`Dolar 6 ayda PPF'nin ${onde ? 'önünde' : 'gerisinde'}. Faiz enflasyonun ${arti ? 'üstünde, bu TL\'yi güçlü tutuyor' : 'altında, bu doları cazip kılıyor'}.`, `PPF 12 ayda ${nbIsaretli(G.ppf12)}, dolar ${nbIsaretli(O.y12)} kazandırdı. ${arti ? "TL'de duran kazandığı için dolara talep azalıyor." : "TL'de duran alım gücü kaybettiği için dolara talep artıyor."}`, 'Sistemde dolar yok, yapman gereken bir şey de yok. Dolar/TL seni gram altının fiyatı üzerinden etkiler.')}${e ? nbDegisti(nbBeri(E.t), L) : ''}${nbBolum('Önümüzdeki dönem')}${typeof dzIkiYol === 'function' ? dzIkiYol() : ''}${gec}${sic}<div class="nb-k"><b>Tablo ne zaman değişir?</b> ${arti ? `Faiz enflasyonun altına inerse (şimdi ${virgul(R.real, 1)} puan üstünde) tablo dolar lehine döner.` : `Faiz enflasyonun üstüne çıkarsa (şimdi ${virgul(-R.real, 1)} puan altında) tablo TL lehine döner.`}</div>${nbBolum('Göstergeler')}${typeof dzDolarSatir === 'function' ? dzDolarSatir() : ''}${h.join('')}${nbKarneAylik('kDolar', 'dolar', "dolar PPF'yi geçer mi?")}</div>`;
}

/* ---------- ortak cetvel (Kıyas > Senaryo): hangisi PPF'yi geçer? ---------- */
/* 2010'dan beri, bugünkü gibi dönemlerden sonra PPF'yi geçme %: p: [6 ay, 12 ay], n: [ay, ayrı dönem]; konutta yılda net %4 kira dahil, m: masraf da düşülünce 12 ay. Üç düzen nabiz.js'teki gibi (EK 47).
   Altın gerideyken faiz enflasyonun üstünde olan 2010 sonrası yalnız 4 ay var; o satır 2001'den beri sayıldı (bas). */
const NB_CETVEL = {
  hepsi: { bist: [53, 51], altin: { onde: { p: [80, 88], n: [158, 4] }, geride: { p: [55, 55], n: [33, 4] }, normal: [76, 82] }, usd: { arti: { p: [49, 58], n: [38, 8] }, eksi: { p: [61, 69], n: [153, 7] }, normal: [58, 67] },
    ist: { iyi: { p: [96, 96], n: [113, 6], m: 76 }, orta: { p: [32, 44], n: [32, 7], m: 22 }, kotu: { p: [25, 20], n: [40, 6], m: 15 }, normal: [68, 70], m: 54 }, tr: { iyi: { p: [94, 94], n: [116, 10], m: 66 }, orta: { p: [50, 62], n: [32, 10], m: 22 }, kotu: { p: [46, 32], n: [37, 5], m: 19 }, normal: [76, 76], m: 49 } },
  arti: { bist: [37, 49], altin: { onde: { p: [82, 91], n: [33, 6] }, geride: { p: [44, 42], n: [55, 6], bas: 2001, N: [55, 61] }, normal: [79, 86] }, usd: { arti: { p: [37, 48], n: [25, 6] }, eksi: { p: [77, 92], n: [12, 7] }, normal: [49, 62] },
    ist: { iyi: { p: [87, 87], n: [23, 8], m: 61 }, geri: { p: [16, 23], n: [13, 3], m: 15 }, normal: [55, 64], m: 44 }, tr: { iyi: { p: [85, 81], n: [26, 8], m: 42 }, geri: { p: [12, 20], n: [10, 4], m: 20 }, normal: [57, 64], m: 36 } },
  eksi: { bist: [58, 51], altin: { onde: { p: [80, 87], n: [125, 7] }, geride: { p: [55, 55], n: [29, 3] }, normal: [75, 81] }, usd: { arti: { p: [77, 77], n: [13, 8] }, eksi: { p: [60, 67], n: [141, 7] }, normal: [61, 68] },
    ist: { iyi: { p: [98, 98], n: [90, 8], m: 80 }, orta: { p: [45, 55], n: [20, 7], m: 25 }, kotu: { p: [26, 21], n: [39, 5], m: 15 }, normal: [72, 72], m: 56 }, tr: { iyi: { p: [97, 98], n: [90, 9], m: 73 }, orta: { p: [77, 82], n: [22, 9], m: 23 }, kotu: { p: [46, 32], n: [37, 5], m: 19 }, normal: [81, 79], m: 52 } }
};
function nbCetvelSatir(k, hal, onde, arti) { // [[anahtar, ad, bugünkü durum, tablo satırı, düzenin normali]] seçilen düzenle, en yükseği önce
  const N = NB_CETVEL[typeof dzMod === 'function' ? dzMod() : 'hepsi'], a = N.altin[onde ? 'onde' : 'geride'], e = N[k][hal] || N[k].geri;
  return [['altin', 'Altın', onde ? "PPF'nin önünde" : "PPF'nin gerisinde", a, a.N || N.altin.normal], ['usd', 'Dolar', arti ? 'faiz enflasyonun üstünde' : 'faiz enflasyonun altında', N.usd[arti ? 'arti' : 'eksi'], N.usd.normal],
    ['bist', 'Borsa', 'yalnız normal oran', { p: N.bist }, null], [k, k === 'tr' ? 'Türkiye konut' : 'İstanbul konut', `tablo ${NB_HAL[hal]}, kira dahil`, e, N[k].normal]].sort((x, y) => y[3].p[1] - x[3].p[1]);
}
function nbCetvel(C) {
  const O = nbOn(), t = D.gold && D.gold.today, k = KY.hedef; if (!O.konut || !t || t.ppf12 === null || !t.real || !C.mevcut.includes(k)) return '';
  const mod = typeof dzMod === 'function' ? dzMod() : 'hepsi', hal = nbKonutHal(C, k, O.konut.kredi.seri).hal, onde = t.ret12m > t.ppf12, arti = t.real.real >= 0, L = nbCetvelSatir(k, hal, onde, arti), E = L.find((x) => x[0] === k), hepsi = mod === 'hepsi';
  const en = L[0], ek = L[1], son = L[3], az = (n) => n && n[0] < 12;
  const ic = `<p>Her varlık için: 2010'dan beri bugünkü gibi dönemlerden${hepsi ? '' : `, ${nbSozD(mod)},`} sonra PPF'yi hangi sıklıkta geçti?</p>${L.map(([, ad, d, q, n]) => bks(ad, `%${q.p[1]}`, '', q.n ? `${d}; ${q.bas ? `${q.bas}'den beri ` : ''}${q.n[0]} ay, ${q.n[1]} ayrı dönem${az(q.n) ? ' (örnek az)' : ''}. ${n ? `Normalde %${n[1]}. ` : ''}6 ayda %${q.p[0]}` : `yönü bilen gösterge yok, normal oran. 6 ayda %${q.p[0]}`)).join('')}
    <div class="yol-k"><b>Konutta masraf da düşülürse</b> (alışta ve satışta %4,4) 12 ayda PPF'yi geçme %${E[3].m}, normalde %${NB_CETVEL[mod][k].m}. Kira yılda net %4 sayıldı.</div>
    <div class="yol-k">${mod === 'arti' ? '<b>Oranlar neden düşük?</b> Faiz enflasyonun üstündeyken PPF\'yi geçmek zordur. 2010\'dan beri 203 ayın 154\'ünde PPF enflasyonun altında kaldığı için “Bütün yıllar” daha yüksek görünür.' : `<b>Normal oranlar neden yüksek?</b> 2010'dan beri 203 ayın 154'ünde PPF enflasyonun altında kazandırdı, geçilmesi kolaydı. Bugün faiz enflasyonun ${arti ? 'üstünde' : 'altında'}.`}</div>
    <div class="yol-k">Altın ve dolar kartlarındaki oranlar 2001'den de başlar, bu yüzden farklıdır. Burada karşılaştırılabilsin diye aynı dönem kullanılır${L.some((x) => x[3].bas) ? '; altın satırında 2010 sonrası yalnız 4 ay benzer olduğu için 2001\'den beri sayıldı' : ''}. Ayrı dönem sayısı az; sıralama bir öneri değildir.</div>`;
  const bas = en[3].p[1] < 50 ? 'Dördü de yarı yarıyanın altında: PPF önde.' : en[3].p[1] < 65 ? 'Hiçbiri belirgin önde değil.' : en[3].p[1] - ek[3].p[1] < 8 ? `${en[1]} ve ${ek[1].toLocaleLowerCase('tr')} önde.` : `${en[1]} önde.`;
  return `<div class="card" id="cetvel">${kb("12 ayda hangisi PPF'yi geçer?", { i: kyBi('cetvel', ic) })}<div class="small sub" style="margin-top:-4px">Bugünkü gibi dönemlerden sonra PPF'yi geçme sıklığı, 2010'dan beri.</div>${nbSecim()}
    <p class="nb-b" style="margin-top:12px">${bas} ${son[3].p[1] < 40 ? `${son[1]} zayıf.` : ''}</p>
    ${L.map(([q, ad, d, x, n]) => `<div class="nb-ar"><span><i class="nb-nk" style="background:${KY_RENK[q]}"></i>${ad} <small>${d}</small></span><b>%${x.p[1]}</b><i class="nb-iz"><i style="left:0;width:${x.p[1]}%"></i>${n ? `<u style="left:${n[1]}%"></u>` : ''}</i></div>`).join('')}
    <div class="nb-a" style="margin-top:12px"><u class="nb-im"></u>kırmızı çizgi: ${hepsi ? 'normalde' : 'bu düzende normalde'} ne kadardı</div></div>`;
}

/* ---------- Bugün ekranında üç nabız ---------- */
function nabizOzet() {
  const O = nbOn(), M = D && D.market, t = D && D.gold && D.gold.today, C = typeof kyBaglam === 'function' ? kyBaglam() : null, L = []; if (!M || !O.borsa || !O.borsa.ih) return '';
  const I = O.borsa.ih, p = nbIhAra(I, 1), k = KY.hedef;
  L.push(['liste', '', 'nabiz', 'Borsa', M.ok ? 'güçlü, alım açık' : 'zayıf, alım kapalı', nbPay(...p), I.alt ? '3 ayda açılma ihtimali' : '3 ayda zayıflama ihtimali', 'i63']);
  if (O.altin && t && t.ppf12 !== null) { const on = t.ret12m > t.ppf12; L.push(['altin', '', 'altinnabiz', 'Altın', on ? "PPF'nin önünde" : "PPF'nin gerisinde", `%${nbTab(NB_ALTIN, on ? 'onde' : 'geride').v.p[2]}`, "12 ayda PPF'yi geçme", 'altin12']); }
  if (O.konut && C && C.iT > 60 && C.mevcut.includes(k)) { const h = nbKonutHal(C, k, O.konut.kredi.seri); L.push(['kiyas', 'evim', 'konutnabiz', k === 'tr' ? 'Konut, Türkiye' : 'Konut, İstanbul', h.r3 > 0 ? 'enflasyonun önünde' : 'enflasyonun gerisinde', `%${nbTab(NB_KONUT[k], h.hal).v.a[0]}`, '6 ayda enflasyonu geçme', `${k}6`]); }
  const Z = typeof DZ === 'function' ? DZ() : null; if (Z) L.unshift(['liste', '', 'duzen', 'Bugünkü düzen', `${Z.faiz ? (Z.faiz.real >= 0 ? 'faiz yüksek, ' : 'faiz enflasyonun altında, ') : ''}dolar ${Z.kur && Z.kur.sakin ? 'sakin' : 'oynak'}`, DZ_HAL[Z.hal].toLocaleLowerCase('tr'), Z.uyari ? 'rezerv, karşılık yok' : Z.hal === 'er' && Z.fon && Z.fon.kar ? 'rezerv, karşılık verildi' : 'rezerv', '']);
  return `<div class="card" id="nabizozet">${kb('Piyasa nabzı')}${typeof otOzet === 'function' ? otOzet() : ''}${L.map(([h, s, id, ad, d, y, a, gv]) => `<button class="nb-oz" data-act="nbGit" data-h="${h}" data-s="${s}" data-id="${id}"><span><b>${ad}</b><small>${d}</small></span><span><b>${gvAl(gv) ? gvIsaret(gvAl(gv).lv, false) : ''}${y}</b><small>${a}</small></span></button>`).join('')}${typeof thOzet === 'function' ? thOzet() : ''}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="nbGit"]'); if (!b) return;
  if (b.dataset.s) { KY.sekme = b.dataset.s; store.set('kySekme', KY.sekme, true); evBolum('fiyat'); location.hash = '#' + b.dataset.h; } else location.hash = `#${b.dataset.h}/nabiz`; // kart, sekmesinin en üstünde açılır
});
