/* Takip: Bugün ekranındaki «Haftanın özeti» ve «Yaklaşan günler». Yalnız bilgi verir; hiçbir kararı etkilemez.
   Takvim kaynakları (22 Aralık 2026): TCMB 2027 PPK takvimi; Fed'in 12 Kasım 2026 tarihli 2027 takvimi. TÜİK 2027 takvimini
   henüz yayımlamadı: enflasyon günü kuralla bulunur (ayın 3'ü, tatilse sonraki iş günü) ve «beklenen» yazılır. */
'use strict';

const TK_PPK = ['2027-01-21', '2027-03-18', '2027-04-22', '2027-06-10', '2027-07-22', '2027-09-16', '2027-10-21', '2027-12-16'];
const TK_FED = [['2027-01-27', '22.00'], ['2027-03-17', '21.00'], ['2027-04-28', '21.00'], ['2027-06-09', '21.00'], ['2027-07-28', '21.00'], ['2027-09-15', '21.00'], ['2027-11-17', '22.00']];

/* ---------- yaklaşan günler ---------- */
function tkOlaylar(V, B, gun = 60) {
  const b = bugunIso(), son = iso(new Date(parseIso(b).getTime() + gun * 86400000)), O = [], ek = (t, ad, ne, saat = '', tip = '') => { if (t >= b && t <= son) O.push({ t, ad, ne, saat, tip }); };
  const M = D.market, F = (D.nabiz && D.nabiz.faiz && D.nabiz.faiz.simdi) || (B && B.reel), fark = F && F.real !== undefined && F.real !== null ? `${F.real >= 0 ? '+' : '−'}${nf(1).format(Math.abs(F.real))} puan` : null, altin = B && B.kural === 'ALTIN';
  for (const g of takvimGunleri(3)) ek(g, 'Sistemin karar günü', M.ok ? 'Borsa o gün de güçlüyse yeni liste alınır, listeden düşen satılır.' : V.hisseler.length ? 'Borsa o gün de zayıfsa eldeki hisseler satılır. Boştaki paranın yeri yeniden belirlenir.' : 'Borsa o güne kadar güçlenirse hisse alınır. Boştaki paranın yeri yeniden belirlenir.', 'akşam', 'karar');
  const y0 = Number(b.slice(0, 4)), m0 = Number(b.slice(5, 7));
  for (let i = 0; i < 4; i++) {
    const y = y0 + Math.floor((m0 - 1 + i) / 12), m = (m0 - 1 + i) % 12; let g = new Date(y, m, 3); while (!isGunu(g)) g = new Date(y, m, g.getDate() + 1);
    ek(iso(g), `${AYLAR[(m + 11) % 12]} enflasyonu (beklenen gün)`, `Faizle enflasyonun farkını değiştirir${fark ? ` (şimdi ${fark})` : ''}. ${B && B.reel && B.reel.on ? 'Fark artıya dönerse 12 aylık karşılaştırmaya dönülür.' : 'Fark eksiye inerse boştaki para altına geçer.'}`, '10.00');
  }
  for (const g of TK_PPK) ek(g, 'Merkez Bankası faiz kararı', altin ? 'Faiz artarsa PPF\'ye dönüş yaklaşır, inerse uzaklaşır.' : 'Faiz inerse PPF\'nin getirisi azalır ve altına geçiş yaklaşır; artarsa tersi olur.', '14.00');
  for (const [g, s] of TK_FED) ek(g, 'Fed faiz kararı (ABD)', 'Altının dolar fiyatını oynatabilir. Sistemde doğrudan bir şey değiştirmez.', s);
  for (const g of TATILLER) { const h = parseIso(g).getDay(); if (h > 0 && h < 6) ek(g, 'Borsa kapalı', 'Resmi tatil, işlem yapılmaz.'); }
  for (const g of YARIM) ek(g, 'Borsa yarım gün', 'Pay piyasası 12.40’ta kapanır. Satış ya da alış varsa öğleden önce yap.', '12.40');
  return O.sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));
}
function tkKalan(t) { const n = Math.round((parseIso(t) - parseIso(bugunIso())) / 86400000); return n === 0 ? 'bugün' : n === 1 ? 'yarın' : `${n} gün`; }
const tkYakin = (t) => (parseIso(t) - parseIso(bugunIso())) / 864e5 <= 2; // önemli gün 2 gün içindeyse liste açık gelir
function tkGunler(V, B) {
  const O = tkOlaylar(V, B); if (!O.length) return '';
  const gun = (o) => [GUNLER[parseIso(o.t).getDay()], o.saat].filter(Boolean).join(' ');
  const satir = (o, i) => `<button class="tk-g ${o.tip}" ${kt('gun_' + i, o.ad, `<p>${o.ne}</p>${bks('Gün', trTarih(o.t).replace(/ \d{4}$/, ''), '', gun(o))}${bks('Kalan', tkKalan(o.t))}`)}><span class="tk-t"><b>${Number(o.t.slice(8))}</b>${AY3[Number(o.t.slice(5, 7)) - 1]}</span><span class="tk-m"><b>${o.ad}</b><em>${gun(o)}</em></span><span class="tk-k">${tkKalan(o.t)}</span></button>`;
  const ilk = O.slice(0, 4), kalan = O.slice(4), n = O[0];
  return katla('gunler', 'Yaklaşan günler', `${kisaTarih(n.t)}, ${tkKalan(n.t)}`, `${ilk.map(satir).join('')}${kalan.length ? `<div class="tk-alt"><button class="lnk" ${kt('gunler2', 'Sonraki günler', kalan.map((o) => bks(`${kisaTarih(o.t)}`, o.ad, '', gun(o))).join(''))}>Devamını gör (${kalan.length})</button><button class="lnk" data-act="takvim">Takvimime ekle</button></div>` : '<button class="lnk" data-act="takvim">Karar günlerini takvimime ekle</button>'}`, tkYakin(n.t));
}

/* ---------- haftanın özeti ---------- */
function tkHafta(p, V, P, B, isVar) {
  const M = D.market, c = M.chart, t = parseIso(D.dataDate), h = t.getDay(), pzt = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((h + 6) % 7)));
  if (!c || !c.xu || c.xu.length < 3 || c.to !== D.dataDate) return '';
  const sim = trSimdi(), sg = sim.getDay(), bitti = h === 5 && (sg === 5 || sg === 6 || sg === 0); // cuma verisi geldiyse hafta tamam
  const n = c.xu.length, yz = (a) => { const x = a[a.length - 1], y = a[a.length - 2]; return x && y ? (x / y - 1) * 100 : null; };
  const xu = yz(c.xu), gA = D.gold && D.gold.chart && D.gold.chart.gram, gr = gA && gA.length > 1 ? yz(gA) : null, G = D.nabiz && D.nabiz.gen, sK = G && G.seriK;
  // portföy: geçen haftanın son kaydından bugüne, para giriş çıkışı ayrılmış
  const k0 = Object.keys(p.snaps || {}).filter((k) => k < pzt).sort().pop(), s0 = k0 && isGunuFarki(k0, pzt) <= 4 ? p.snaps[k0] : null;
  const f = p.flows.reduce((a, x) => a + x.amount, 0), pf = s0 && s0.v > 0 ? V.toplam - s0.v - (f - s0.f) : null, pp = s0 && s0.v > 0 ? s0.v * ppfDonem(k0, D.dataDate) / 100 : null;
  const sat = (ad, deger, alt = '', cls = '') => `<div class="row"><span class="sub">${ad}${alt ? `<em class="tk-e">${alt}</em>` : ''}</span><b class="${cls}">${deger}</b></div>`, yon = (x) => (Math.abs(x) < 0.05 ? '' : x > 0 ? 'up' : 'dn');
  const onceOk = c.sma && c.sma[n - 2] ? c.xu[n - 2] > c.sma[n - 2] : null, dondu = onceOk !== null && onceOk !== M.ok;
  const uz = M.ok ? `ortalamasının ${yuzde1(M.diffPct)} üstünde` : `güçlenmesi için ${yuzde1((M.sma200 / M.xu100 - 1) * 100)} yükselmesi gerekiyor`;
  const durum = dondu ? `<b>Borsa bu hafta ${M.ok ? 'güçlendi' : 'zayıfladı'}.</b> ${M.ok ? 'Hisse alımı açıldı.' : 'Yeni hisse alımı kapandı.'}` : `Borsa hâlâ ${M.ok ? 'güçlü' : 'zayıf'}; ${uz}.`;
  const yer = B.secim === null ? '' : P.transfer ? (P.transfer.kalan ? ` Boştaki para ${P.transfer.yon === 'altina' ? 'altına' : 'PPF\'ye'} geçecek.` : ' Altın fonu alımlar için satılacak.') : ` Boştaki para ${B.secim === 'ALTIN' ? 'altın fonunda' : 'PPF\'de'} kalıyor.`;
  const kg = D.nextMonthEnd, kyr = kg ? `${kisaTarih(kg)} ${GUNLER[parseIso(kg).getDay()]}` : '';
  const yap = isVar ? 'Yukarıdaki listede bekleyen işleri yap.' : `Bir şey yapmana gerek yok.${kg ? ` Sıradaki karar ${kyr} akşamı.` : ''}`;
  const id = bitti ? `hafta_${pzt}` : 'hafta', ad = bitti ? 'Haftanın özeti' : 'Bu hafta';
  return katla(id, ad, `borsa ${pct(xu)}`, `<div class="small muted">${kisaTarih(pzt)} – ${kisaTarih(D.dataDate)}</div>
    <div class="tk-b">Ne değişti?</div>${sat('BIST100', pct(xu), '', yon(xu))}${gr === null ? '' : sat('Gram altın', pct(gr), '', yon(gr))}${sK && sK.length > 1 && sK[sK.length - 2] !== null ? sat('Yükselişteki hisse oranı', `%${nf(0).format(sK[sK.length - 2])} → %${nf(0).format(sK[sK.length - 1])}`) : ''}${pf === null ? '' : sat('Portföyün', kzTl(pf), `hepsi PPF'de olsa ${kzTl(pp)}`, kzSinif(pf))}
    <div class="tk-b">${dondu ? 'Önemli değişiklik' : 'Ne aynı kaldı?'}</div><div class="small sub">${durum}${yer}</div>
    <div class="tk-b">Sen ne yapacaksın?</div><div class="small sub">${yap}</div>`, bitti || dondu);
}
