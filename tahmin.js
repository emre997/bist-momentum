/* Beklenti ekranı (Piyasa › Beklenti): piyasa tahminlerinin ortalaması, geçmişteki yanılma payı ve güven puanı. Hiçbiri kararı etkilemez.
   Veri: data.json → tahmin (motor: tahmin.py, ölçüt EK 32 ve EK 33); kurumların tahminleri kurum_tahmin.json.
   Güven puanı, geçmişteki tahminlerin kaçının yakın çıktığını söyler; yön söylemez. nabiz_ek.js'ten sonra yüklenir. */
'use strict';

const THV = () => (D && D.tahmin && D.tahmin.L && D.tahmin.L.enf ? D.tahmin : null);
const TH_AY = (a) => `${AYLAR[Number(a.slice(5)) - 1]} ${a.slice(0, 4)}`, thSon = (a) => (a.slice(5) === '12' ? `${a.slice(0, 4)} sonu` : TH_AY(a));
const thY = (x, d = 1) => `%${virgul(x, d)}`, thEk = (x) => `%${Math.round(x)}'${kyEkE(Math.round(x))}`, thLv = (p) => (p >= 7 ? 3 : p >= 4 ? 2 : 1);
const thPuan = (g) => (g ? `<span class="th-p" role="img" aria-label="güven puanı 10 üzerinden ${g.p}">${gvIsaret(thLv(g.p), false).replace(/ role="img" aria-label="[^"]*"/, '')}<b>${g.p}</b>/10</span>` : '');
const TH = { // soru, birim, «yakın» sayılmak için en çok sapma
  enf: ['Enflasyon', (x) => thY(x), '5 puan'], faiz: ['Politika faizi', (x) => thY(x), '5 puan'], dolar: ['Dolar', (x) => `${num(x, 1)} TL`, '%10'], altin: ['Altın, ons', (x) => `${num(x)} $`, '%10'],
  bist: ['BIST100', (x) => num(Math.round(x / 10) * 10), '%10'], zam: ['Memur zammı', (x) => thY(x), '1 puan'], kira: ['Kira artış tavanı', (x) => thY(x), '2 puan']
};
const thAna = (v) => v.H.slice().sort((a, b) => (b.n || 0) - (a.n || 0) || (a.h < b.h ? -1 : 1))[0]; // en çok kaynağın baktığı vade öne çıkar

function thSerit(z, x, yaz) { // soluk: yanılma payı, parlak: kaynakların en düşüğü ile en yükseği, nokta: ortalama, çizgi: şimdi
  const [a, b] = z.r, n = [a, b, z.o].concat(z.u || [], x === null || x === undefined ? [] : [x]), lo = Math.min(...n), hi = Math.max(...n), y = (v) => (2 + (v - lo) / (hi - lo || 1) * 96).toFixed(1);
  if (b - a < 0.5 && z.o < 100) return `<span class="th-u"><span>yanılma payı çok küçük: <b>${yaz(a)} – ${yaz(b)}</b></span>${x === null || x === undefined ? '' : `<span>şimdi ${yaz(x)}</span>`}</span>`; // şerit bu kadar küçük farkı olduğundan büyük gösterir
  return `<span class="th-s" aria-hidden="true"><i class="r" style="left:${y(a)}%;width:${(y(b) - y(a)).toFixed(1)}%"></i>${z.u && z.u[1] > z.u[0] ? `<i class="k" style="left:${y(z.u[0])}%;width:${Math.max(1, y(z.u[1]) - y(z.u[0])).toFixed(1)}%"></i>` : ''}${x === null || x === undefined ? '' : `<u style="left:${y(x)}%"></u>`}<em style="left:${y(z.o)}%"></em></span>
    <span class="th-u"><span>yanılma payıyla <b>${yaz(a)} – ${yaz(b)}</b></span>${x === null || x === undefined ? '' : `<span>şimdi ${yaz(x)}</span>`}</span>`;
}
function thKaynak(z, yaz, ank) { // kim ne dedi
  const t = (s) => `${AYLAR[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`, L = (z.k || []).map(([ad, v, s, u]) => [v, `${ad}${u ? ` <a class="dn-l" href="${esc(u)}" target="_blank" rel="noopener">kaynak</a>` : ''}`, t(s)]);
  if (z.ank !== null && z.ank !== undefined) L.push([z.ank, 'Merkez Bankası anketi', `${TH_AY(ank)}, piyasa uzmanlarının ortalaması`]);
  return `<h4>Kim ne bekliyor?</h4>${L.sort((a, b) => a[0] - b[0]).map(([v, ad, alt]) => bks(ad, yaz(v), '', alt)).join('')}${bks('<b>Ortalama</b>', yaz(z.o), '', 'her kaynak tek oy')}`;
}
function thGuven(id, z) { // puan nasıl bulundu, aralık geçmişte tuttu mu
  const g = z.g, e = TH[id][2]; if (!g) return '';
  const zor = id === 'zam' ? `, zamma ${z.kal} ay kala` : id === 'kira' ? `, ${z.kal} ay önceden` : '';
  return `<div class="gv-k"><h4>Güven puanı ${thPuan(g)}</h4><p>Geçmişteki tahminlerin kaçı yakın çıktı? Yakın sayılmak için en çok ${e} sapabilir.</p>${bks('Bütün geçmiş', `%${g.a}`, '', `${g.n} tahmin${zor}`)}${bks('Son 5 yıl', `%${g.s}`)}
    <div class="yol-k">Puan, ikisinin küçüğüdür.${z.tut === null || z.tut === undefined ? '' : ` Yanılma payı 10 seferin 8'ini tutsun diye kuruldu; o gün bilinenlerle hesaplansaydı 100 seferin <b>${z.tut}</b> tanesini tutardı.`}${z.eski ? ' Bu tahminler 4 aydan eski, bu yüzden puan 0.' : ''}</div></div>`;
}
const thGec = (id, L, yaz, not = '') => (L && L.length ? `<h4>Geçmişte ne dendi, ne oldu?</h4><div class="nb-t h"><span></span><span>Tahmin</span><span>Olan</span><span>Fark</span></div>${L.slice().reverse().map(([y, e, o]) => { const p = ['enf', 'faiz', 'zam'].includes(id), f = p ? o - e : (o / e - 1) * 100;
  return `<div class="nb-t"><span>${id === 'zam' ? `${AY3[Number(y.slice(5)) - 1]} ${y.slice(0, 4)}` : y}</span><span>${yaz(e)}</span><span>${yaz(o)}</span><b>${Math.abs(f) < (p ? 0.05 : 0.5) ? '' : f > 0 ? '+' : '−'}${p ? virgul(Math.abs(f), 1) : `%${Math.round(Math.abs(f))}`}</b></div>`; }).join('')}${not ? `<div class="note" style="margin-top:6px">${not}</div>` : ''}` : '');

function thSoz(id, v, z, yaz) { // satırın altındaki tek cümle
  if (id === 'zam') return z.kes !== null ? `%${virgul(z.kes, 1)} kısmı şimdiden kesinleşti. ${z.kal === 1 ? 'Son ayın enflasyonu açıklanınca belli olur.' : `Geriye ${z.kal} ayın enflasyonu kaldı.`}` : `%${virgul(z.soz, 1)} toplu sözleşme zammı kesin, gerisi enflasyon farkı.`;
  if (id === 'kira') return `${TH_AY(v.ay)} sözleşmelerinde sınır ${thY(v.x)}. Son 12 ayın ortalama enflasyonudur, bu yüzden yavaş değişir.`;
  if (id === 'altin' || id === 'bist') { const f = (z.o / v.x - 1) * 100; return `Bugünden %${Math.round(Math.abs(f))} ${f >= 0 ? 'yukarıda' : 'aşağıda'}. ${z.sik < 40 ? `Bu kadar artış geçmişte az görüldü: benzer sürelerin %${z.sik}'${['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][z.sik % 10] || 'u'}.` : ''}`; }
  const ne = { enf: 'enflasyon', faiz: 'faiz', dolar: 'dolar' }[id], ust = z.dus >= 50, d = ust ? z.dus : 100 - z.dus;
  const son = z.d5 !== undefined && ust && z.d5 < 60 ? ' Son 5 yılda ise yarı yarıya.' : '';
  if (thDuz(id, z)) return `Uzmanların ortalaması ${yaz(z.o)}. Ama eski tahminlerin %${d} kadarında${z.d5 !== undefined ? ` (son 5 yılda %${ust ? z.d5 : 100 - z.d5})` : ''} enflasyon beklenenden yüksek çıktı; öne o pay eklenmiş rakamı koydum.`;
  if (id === 'dolar' && typeof dzYol === 'function') return `Kur tutulmaya devam ederse ${yaz(z.o)}, rezerv erirken para ucuzlarsa ${yaz(z.m)} ve üstü. ${dzYol() === 'bozuk' ? 'Şu an ikinci yol önde.' : 'Şu an ilk yol önde.'}`;
  if (id === 'faiz' && typeof dzFaizNot === 'function' && dzFaizNot()) return `Eski tahminlerin %${d} kadarında faiz beklenenden ${ust ? 'yüksek' : 'düşük'} çıktı.${son} O payla ${yaz(z.m)} civarı. ${dzFaizNot()}`;
  return `Eski tahminlerin %${d} kadarında ${ne} beklenenden ${ust ? 'yüksek' : 'düşük'} çıktı.${son} O payla ${yaz(z.m)} civarı.`;
}
const thDuz = (id, z) => id === 'enf' && z.m && z.dus >= 60 && z.m - z.o >= 1; // uzmanlar enflasyonda hep aynı yöne şaştı: düzeltilmiş rakam öne geçer
const thDeg = (id, z) => (thDuz(id, z) ? z.m : z.o);
function thDiger() { // TÜİK dışındaki ölçüler ve PPF'nin onlara göre alım gücü
  const q = THV().diger, t = D.gold && D.gold.today, r = t && t.real; if (!q || !q.L || !r || t.ppf12 === null) return ''; const re = (e) => ((1 + t.ppf12 / 100) / (1 + e / 100) - 1) * 100;
  return `<h4>Enflasyonu başkaları nasıl ölçüyor?</h4><div class="nb-t h"><span>${TH_AY(q.ay)}</span><span>12 ay</span><span></span><span>PPF, ona göre</span></div>${[['TÜİK, resmî', r.infl12], ...q.L].map(([ad, v, , u]) => `<div class="nb-t"><span>${ad}${u ? ` <a class="dn-l" href="${esc(u)}" target="_blank" rel="noopener">kaynak</a>` : ''}</span><span>${thY(v)}</span><span></span><b class="${kySinif(re(v))}">${kyD(re(v))}</b></div>`).join('')}<div class="yol-k">Zamlar, kira sınırı ve uygulamadaki bütün “alım gücü” hesapları TÜİK'e göredir. Senin sepetin farklıysa PPF'nin gerçek kazancı da farklıdır.</div>`;
}
function thBlok(id) {
  const T = THV(), v = T.L[id]; if (!v || !v.H.length) return '';
  const [ad, , ] = TH[id], yaz = TH[id][1], z = id === 'zam' || id === 'kira' ? v.H[0] : thAna(v), dig = v.H.filter((q) => q !== z), G = v.gram;
  const vade = id === 'zam' || id === 'kira' ? TH_AY(z.h) : thSon(z.h), kac = z.n > 1 ? `, ${z.n} kaynağın ortalaması` : '';
  const zamIc = (q) => `<h4>${TH_AY(q.h)}</h4>${bks('Toplu sözleşme zammı', thY(q.soz), '', 'kesin')}${bks('Enflasyon farkı', thY(q.far), '', `6 aylık enflasyon ${thY(q.k6)} beklenir, önceki zam ${thY(q.once)}`)}${bks('<b>Toplam zam</b>', thY(q.o), '', `yanılma payıyla ${thY(q.r[0])} – ${thY(q.r[1])}`)}`;
  const not = { altin: 'Londra altın piyasası birliğinin (LBMA) her ocakta yayımladığı uzman ortalaması ile yılın son fiyatı. Uzmanlar yıl ortalamasını tahmin eder; burada yıl sonuyla karşılaştırıldı. En üst satır bugünkü fiyatla.', bist: 'Yılbaşında yayımlanan strateji raporlarındaki hedeflerin ortancası ile yılın son kapanışı. En üst satır bugünkü kapanışla.', enf: 'Ocak anketindeki yıl sonu beklentisi ile gerçekleşen.', dolar: 'Ocak anketindeki yıl sonu beklentisi ile yılın son kuru.', faiz: 'Bir önceki aralık anketindeki 12 ay sonrası beklentisi ile gerçekleşen.', zam: 'Zamdan bir ay önce beklenen 6 aylık enflasyon ile gerçekleşen. Zammı belirleyen bu rakamdır.' }[id];
  const ic = () => `${id === 'zam' ? `<p>Zam iki parçadan oluşur: toplu sözleşmedeki oran ve 6 aylık enflasyonun önceki zammı aşan kısmı. İkisi üst üste eklenir.</p>${v.H.map(zamIc).join('')}` : id === 'kira' ? `<p>Kira en çok, yenilendiği aydan önceki 12 ayın ortalama enflasyonu kadar artırılabilir.</p>${bks(`${TH_AY(v.ay)}`, thY(v.x), '', 'açıklandı')}${v.H.map((q) => bks(TH_AY(q.h), thY(q.o), '', `beklenen; yanılma payıyla ${thY(q.r[0])} – ${thY(q.r[1])}`)).join('')}` : `${thDuz(id, z) ? `<p><b>${yaz(z.m)}</b>, uzmanların ortalamasına geçmişteki ortanca yanılma payı eklenince çıkan rakam. 2024'ten beri enflasyon her seferinde uzmanların beklediğinden yüksek geldi.</p>` : ''}${thKaynak(z, yaz, T.ank)}${id === 'enf' ? thDiger() : ''}`}
    ${G && G.o ? `<h4>Gram altın</h4>${bks('Tahminler tutarsa', `${num(Math.round(G.o / 10) * 10)} TL`, '', `ons ${num(z.o)} $ × dolar ${num(G.kur, 1)} TL ÷ 31,1`)}${bks('Yanılma payıyla', `${num(Math.round(G.r[0] / 10) * 10)} – ${num(Math.round(G.r[1] / 10) * 10)}`, '', 'gram altının geçmişteki 12 aylık hareketlerinden')}${bks('Şimdi', `${num(G.x)} TL`)}` : ''}
    ${thGuven(id, z)}${dig.filter((q) => q.g).map((q) => `<div class="yol-k"><b>${id === 'zam' || id === 'kira' ? TH_AY(q.h) : thSon(q.h)}</b> için puan ${q.g.p}/10: geçmişte %${q.g.a}, son 5 yılda %${q.g.s} yakın çıktı.</div>`).join('')}${thGec(id, v.gec, yaz, not)}`;
  return `<button class="nb-on th-b" id="th-${id}" ${kt('th_' + id, ad, ic)}><span class="nb-ss"><span class="nb-s">${ad}</span>${thPuan(z.g)}</span>
    <span class="th-v"><b>${yaz(thDeg(id, z))}</b><small>${thDuz(id, z) ? `${vade}, geçmişteki yanılma payıyla` : `${vade}${kac}`}</small></span>${thSerit(z, id === 'zam' ? null : v.x, yaz)}
    ${G && G.o ? `<span class="th-d"><span>Gram altın</span><b>${num(Math.round(G.o / 10) * 10)} TL</b><small>şimdi ${num(G.x)}</small></span>` : ''}${dig.map((q) => `<span class="th-d"><span>${id === 'zam' || id === 'kira' ? TH_AY(q.h) : thSon(q.h)}</span><b>${yaz(q.o)}</b>${q.g ? `<small>${thPuan(q.g)}</small>` : ''}</span>`).join('')}
    <span class="nb-a">${thSoz(id, v, z, yaz)}${z.eski ? ' Tahminler 4 aydan eski.' : ''}</span></button>`;
}

/* ---------- beklentiler tutarsa 100 TL ne olur? ---------- */
const TH_AD = { ppf: 'PPF', dolar: 'Dolar', altin: 'Gram altın', bist: 'BIST100' };
function thYuz() {
  const Y = THV().yuz, E = Y && Y.L.find((x) => x[0] === 'enf'), L = Y ? Y.L.filter((x) => TH_AD[x[0]]) : []; if (!E || L.length < 2) return '';
  const en = E[4] || E[1], rl = (x) => (x / en - 1) * 100; // enflasyon: geçmişteki yanılma payı eklenmiş beklenti
  const lo = Math.min(...L.map((x) => x[2]), 95), hi = Math.max(...L.map((x) => x[3])), y = (v) => (1 + (v - lo) / (hi - lo) * 98).toFixed(1), sag = L.filter((x) => x[2] >= en).map((x) => TH_AD[x[0]]), S = L.slice().sort((a, b) => b[2] - a[2]); // en sağlam alt uç önce
  const sure = Y.ay === 12 ? '12 ay sonra' : `${Y.ay} ay sonra`;
  const ic = `<p>Bugün 100 TL koysan ${thSon(Y.h)} kaç olur? Rakamlar TL olarak; alım gücün ancak enflasyonu geçersen artar.</p>
    <div class="nb-t h"><span></span><span>Tahmin</span><span>Geçmişin ortası</span><span>Yanılma payı</span></div>${[E, ...S].map((x) => `<div class="nb-t"><span>${x[0] === 'enf' ? 'Enflasyon' : TH_AD[x[0]]}</span><b>${x[1]}</b><span>${x[4]}</span><span>${x[2]}–${x[3]}</span></div>`).join('')}
    <h4>Enflasyon düşülünce alım gücü</h4>${S.map((x) => bks(TH_AD[x[0]], nbIsaretli(rl(x[1])), kySinif(rl(x[1])), `geçmişin ortasıyla ${nbIsaretli(rl(x[4]))}`)).join('')}<div class="yol-k">Enflasyon için uzmanların ${E[1] - 100} değil, geçmişteki yanılma payı eklenmiş %${en - 100} rakamı kullanıldı.</div>
    <div class="yol-k"><b>Geçmişin ortası:</b> tahminler eskisi kadar şaşarsa çıkacak rakam. Altın ve borsada, fiyatın kendi geçmiş hareketlerinin ortasıdır.</div>
    <div class="yol-k">PPF'de vergi düşüldü, faiz beklentiyle birlikte iner varsayıldı. Dolar, altın ve borsada alım satım masrafı ve vergi yok; borsada temettü de yok.</div>`;
  return `<div class="card" id="th-yuz">${kb('Beklentiler tutarsa', { i: bi('thyuz', 'Beklentiler tutarsa 100 TL', ic), sag: sure })}<p class="th-a">Bugünkü 100 TL kaç olur?</p>
    <div class="th-y" style="--e:${y(en)}">${S.map((x) => `<div><span>${TH_AD[x[0]]}</span><span class="th-s" aria-hidden="true"><i class="r" style="left:${y(x[2])}%;width:${(y(x[3]) - y(x[2])).toFixed(1)}%"></i><u class="no" style="left:${y(x[4])}%"></u><em style="left:${y(x[1])}%"></em></span><b>${x[1]}</b><small>${x[2]}–${x[3]}</small></div>`).join('')}</div>
    <div class="th-g"><span><em></em>tahmin tutarsa</span><span><u class="no"></u>geçmişin ortası</span><span><i></i>yanılma payı</span><span><s></s>enflasyon, ${en}</span></div>
    <div class="nb-k">${sag.length ? `Yanılma payının alt ucunda bile beklenen enflasyonun üstünde kalan: <b>${sag.join(', ')}</b>. ` : 'Yanılma payının alt ucunda beklenen enflasyonu geçen yok. '}Tahmin tutarsa alım gücü: ${L.filter((x) => x[0] === 'ppf' || x[0] === 'dolar').map((x) => `${TH_AD[x[0]]} ${nbIsaretli(rl(x[1]))}`).join(', ')}. Altın ve borsada tahmin yüksek, güven puanı düşük; bu kadar artış geçmişte az görüldü.${Y.basabas ? ` Enflasyon ${thEk(Y.basabas)} çıkarsa PPF de alım gücünü ancak korur.` : ''}</div></div>`;
}

/* ---------- ekran ---------- */
function thTuttu() { // canlı kayıt: her anket ayının tahmini bir kez yazılır
  const C = THV().canli, ad = { enf: 'Enflasyon', faiz: 'Faiz', dolar: 'Dolar', altin: 'Ons altın', bist: 'BIST100' }; if (!C) return '';
  const ic = `<p>Buradaki tahminler her ay bir kez kaydedilir ve değiştirilmez. Hedef ay gelince yanına gerçekleşen yazılır.</p>${C.L.length ? `<div class="nb-t h"><span></span><span>Tahmin</span><span>Olan</span><span>Yakın mı?</span></div>${C.L.slice().reverse().map(([i, a, h, o, g, y]) => `<div class="nb-t"><span>${ad[i]}<br><small>${AY3[Number(a.slice(5)) - 1]} → ${AY3[Number(h.slice(5)) - 1]} ${h.slice(0, 4)}</small></span><span>${TH[i][1](o)}</span><span>${TH[i][1](g)}</span><b>${y ? 'evet' : 'hayır'}</b></div>`).join('')}` : `<div class="yol-k">Kayıt ${TH_AY(C.bas)} ayında başladı. İlk sonuç, yılın enflasyonu açıklanınca yazılır.</div>`}`;
  return `<button class="nb-on nb-kr" ${kt('thtuttu', 'Beklentiler tuttu mu?', ic)}><span class="nb-s">Beklentiler tuttu mu?</span><span class="nb-a">${C.n ? `Canlı kayıtta ${C.n} tahminin ${C.y} tanesi yakın çıktı.` : `Canlı kayıt ${TH_AY(C.bas)} ayında başladı, ilk sonuç ocakta.`}</span></button>`;
}
function beklentiEkrani() {
  const T = THV(); if (!T) return '';
  const E = T.L.enf, F = T.L.faiz, U = T.L.dolar, e = thAna(E), f = thAna(F), u = thAna(U), z = T.L.zam && T.L.zam.H[0], Y = T.yuz || {}, gec = (ad, a, b) => (Math.abs(Math.round(a) - Math.round(b)) < 1 ? `${ad} ${thY(b, 0)} civarında kalır` : `${ad} ${thY(a, 0)}'${kyEk(Math.round(a))} ${thEk(b)} ${b < a ? 'iner' : 'çıkar'}`);
  const ne = `${gec('Enflasyon', E.x, thDeg('enf', e))}${thDuz('enf', e) ? ` (uzmanlar ${thY(e.o, 0)} diyor, ${e.d5 >= 95 ? 'ama son 5 yılda hep' : 'ama çoğu kez'} düşük kaldılar)` : ''}, ${gec('politika faizi', F.x, f.o)}; dolar ${num(u.o, 0)} TL olur.`;
  const uzun = [e, f, u].concat(T.L.altin ? T.L.altin.H[0] : [], T.L.bist ? T.L.bist.H[0] : []).map((q) => q.g.p), kisa = [z && { a: `${AYLAR[Number(z.h.slice(5)) - 1].toLocaleLowerCase('tr')} memur zammı`, p: z.g.p }].concat(E.H.filter((q) => q !== e && q.g).map((q) => ({ a: `${q.h.slice(0, 4)} sonu enflasyonu`, p: q.g.p })), T.L.kira ? { a: 'kira tavanı', p: T.L.kira.H[0].g.p } : []).filter(Boolean).sort((a, b) => b.p - a.p);
  const guven = `${Math.max(...uzun) > 5 ? `Puanlar 10 üzerinden ${Math.min(...uzun)} ile ${Math.max(...uzun)} arasında; düşük puanlıya yalnız yön için bak.` : `Uzun vadeliler geçmişte sık şaştı, puanları 10 üzerinden ${Math.min(...uzun)}-${Math.max(...uzun)}.`} En sağlamları: ${kisa.slice(0, 2).map((q) => `${q.a} ${q.p}`).join(', ')}.`;
  const ben = `${z ? `${TH_AY(z.h).split(' ')[0]} memur zammı ${thY(z.o)} civarı bekleniyor. ` : ''}${Y.basabas ? `Enflasyon ${thEk(Y.basabas)} kadar yükselmezse PPF alım gücünü artırır; uzmanların beklentisi ${thY(e.o, 0)}, geçmiş yanılmayla ${thY(e.m, 0)}.` : ''}`;
  const nas = `<p>Her satır, uzmanların ve kurumların tahminlerinin ortalamasıdır. Yanında bu tür tahminlerin geçmişte ne kadar şaştığı ve bir güven puanı durur.</p><p><b>Güven puanı:</b> geçmişte benzer 10 tahminden kaçı yakın çıktı. 7 ve üstü güvenilir, 4-6 orta, 3 ve altı zayıf.</p><p><b>Yanılma payı:</b> geçmişteki yanılmalar kadar aşağısı ve yukarısı; 10 seferin 8'ini tutması beklenir.</p><p>Anket her ay kendiliğinden yenilenir (son: ${TH_AY(T.ank)}). Bankaların ve aracı kurumların tahminleri ayın 1'inde ve 16'sında yenilenir; 4 aydan eskisi ortalamaya girmez.</p><p>Bunlar tahmindir, yatırım tavsiyesi değildir. Alım satım kuralların bu ekrana bakmaz.</p>`;
  let ilk = '<div class="th-g ust"><span><em></em>ortalama tahmin</span><span><i class="k"></i>en düşük ve en yüksek tahmin</span><span><i></i>yanılma payı</span><span><u></u>şimdi</span><span><b>3</b>/10 güven puanı</span></div>'; // işaretlerin anlamı, ilk çubuklu kartın başında
  const bol = (ad, L) => { const h = L.map(thBlok).filter(Boolean).join(''), g = ilk; if (!h) return ''; ilk = ''; return `<div class="card">${kb(ad)}${g}${h}</div>`; };
  return `<div class="card" id="beklenti">${kb('Piyasa ne bekliyor?', { i: bi('thnot', 'Beklenti ekranı', nas), sag: TH_AY(T.ank) })}
    <div class="uc">${[['Beklenen', ne, 'ne'], ['Ne kadar güvenmeli?', guven, ''], ['Benim için ne demek?', ben, '']].filter((x) => x[1]).map(([s, t, c]) => `<p${c ? ` class="${c}"` : ''}><b>${s}</b>${t}</p>`).join('')}</div>${thTuttu()}</div>${thYuz()}${bol('Enflasyon ve gelir', ['enf', 'zam', 'kira'])}${bol('Faiz ve kur', ['faiz', 'dolar'])}${bol('Yatırım', ['altin', 'bist'])}`; // önce sonuç: 100 TL kaç olur; ayrıntı altında
}
function thOzet() { // Bugün ekranındaki satır
  const T = THV(); if (!T) return ''; const e = thAna(T.L.enf), u = thAna(T.L.dolar), z = T.L.zam && T.L.zam.H[0];
  return `<button class="nb-oz" data-act="thGit"><span><b>Beklentiler ${gvIsaret(thLv(e.g.p), false)}</b><small>dolar ${num(u.o, 0)} TL${z ? `, ${AYLAR[Number(z.h.slice(5)) - 1].toLocaleLowerCase('tr')} zammı ${thY(z.o)}` : ''}</small></span><span><b>${thY(thDeg('enf', e), 0)}</b><small>${thSon(e.h)} enflasyon</small></span></button>`;
}
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-act="thGit"]')) location.hash = '#liste/beklenti'; });
