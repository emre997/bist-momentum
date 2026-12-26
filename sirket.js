/* Hisse kartının şirket tarafı (#arastir/THYAO): Bir bakışta, Lehine ve aleyhine, Alsam ne olur?, Karar defterim; Şirket bölümünde kâr, değer ve bilanço günleri; Geçmiş'te fiyatın gerçek hâli.
   Rakamlar sirket.json'dan (motor: sirket.py, kaynak KAP'taki finansal raporlar), fiyatlar arastir.json ve seri/ klasöründen. Tanımlar EK 70.
   Kararlar (bm.arsKarar) ve denenen tutar (bm.arsTutar) telefonda ve yedekte durur. Yalnız bilgidir: listeyi, kararı ve emirleri değiştirmez. kimlik.js'ten sonra yüklenir. */
'use strict';

/* ---------- veri ---------- */
let SRK = null, SRK_SAAT = 0, SRK_BEK = null, SRK_YOK = false; // sirket.json, son deneme saati, süren indirme, son deneme başarısız
let SRK_GOR = 'yil', SRK_PB = 'usd', SRK_F = null, SRK_KP = 0; // yıllar mı çeyrekler mi; fiyatın birimi; yazılan karar { k, d, ne, vaz, bak }; kapatılan kararın numarası
function srkYukle() {
  if (SRK_BEK) return SRK_BEK; SRK_SAAT = Date.now();
  return SRK_BEK = arsJson('sirket.json').then((x) => { if (!x || !x.v || !x.ort || !x.tufe) throw new Error('sirket.json eksik'); SRK_YOK = false; if (SRK && JSON.stringify(SRK) === JSON.stringify(x)) return; SRK = x; arsCiz(); }).catch((e) => { console.warn('şirket', e); const ilk = !SRK && !SRK_YOK; SRK_YOK = true; if (ilk) arsCiz(); }).finally(() => { SRK_BEK = null; });
}
setTimeout(srkYukle, 2300);
const srkIste = () => { if (Date.now() - SRK_SAAT > (SRK ? 216e5 : 2e4)) srkYukle(); }; // kimlik.js'teki gibi: inemediyse 20 saniye, indiyse 6 saat sonra
const srkBekle = () => (SRK_YOK ? `<div class="card"><div class="small sub">Şirket rakamları inemedi. İnternet bağlantını kontrol et.</div><button class="btn ghost sm" style="margin-top:12px" data-act="srkYeniden">Yeniden dene</button></div>` : '<div class="card" aria-busy="true"><div class="small sub ars-bk">Şirket rakamları yükleniyor</div></div>');
const srkVar = (k) => !!(SRK && SRK.v[k]), srkB30 = (f) => Object.keys(SRK.v).filter((k) => ARS.v[k] && ARS.v[k].b === 30 && f(SRK.v[k]));

/* ---------- yazım ---------- */
const srkBi = (q) => (q.t === 'd' ? 'dolar' : 'TL');
const srkSy = (x) => { const a = Math.abs(x); return `${x < 0 ? '−' : ''}${nf(a >= 99.95 ? 0 : a >= 0.095 || a < 0.005 ? 1 : 2).format(a)}`; }; // 68,7 ya da 433 ya da 0,04
const srkPr = (x, q) => (Math.abs(x) >= 0.9995 ? `${srkSy(x)} milyar ${srkBi(q)}` : `${x < 0 ? '−' : ''}${nf(0).format(Math.abs(x) * 1000)} milyon ${srkBi(q)}`);
const srkAy = (s) => `${AYLAR[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`, srkYilEk = (y, tur) => `${y}'${sayiEk(y, tur)}`;
const srkDonem = (d) => { const [y, c] = d.split('/'); return c === '4' ? `${y} yıllık` : `${y} ${c}. çeyrek`; }; // 2026/3 → 2026 3. çeyrek
const srkKat = (x) => (x >= 2 ? `${nf(x >= 10 ? 0 : 1).format(x)} katına çıktı` : null);
function srkDeg(yeni, eski) { // iki dönemin kârı: [yazı, yön]; yön 1 iyi, −1 kötü, 0 aynı
  if (yeni === null || eski === null || yeni === undefined || eski === undefined) return null;
  if (eski <= 0) return yeni > 0 ? ['zarardan kâra geçti', 1] : yeni > eski ? ['zararı azaldı', 0] : ['zararı büyüdü', -1];
  if (yeni <= 0) return ['kârdan zarara döndü', -1];
  const c = yeni / eski - 1; return srkKat(yeni / eski) ? [srkKat(yeni / eski), 1] : [Math.abs(c) < 0.005 ? 'değişmedi' : `%${nf(0).format(Math.abs(c) * 100)} ${c > 0 ? 'arttı' : 'azaldı'}`, c >= 0.1 ? 1 : c <= -0.1 ? -1 : 0];
}
const srkSat = (q) => !['b', 's', 'a'].includes(q.g) && [q.o, ...q.y.map((x) => x.slice(1)), ...q.c.map((x) => x.slice(1))].some((x) => x[1] !== null && Math.abs(x[1]) >= 5e-4); // banka, sigorta, aracı kurum ve satışı olmayan holdingde satış gösterilmez
const srkSatDeg = (q) => (q.q && srkSat(q) && q.q[2] > 0 && q.q[3] > 0 ? srkDeg(q.q[2], q.q[3]) : null);
const srkPay = (q) => (q.g || !(q.o[0] > 0) || !(q.o[1] > 0) || q.o[0] / q.o[1] < 0.4 ? 0 : q.o[0] / q.o[1]); // kâr, satışın %40'ı ve fazlasıysa çoğu ana iş dışından gelir
const srkPaySoz = (q) => { const r = Math.round(srkPay(q) * 100); return r >= 100 ? 'Kârı satışından büyük' : `Kârı satışının %${r}'${sayiEk(r, 'si')} kadar`; };
const srkHy = (q) => ((Number(q.r[3].slice(5, 7)) - 3 * Number(q.r[2].slice(5))) % 12 + 12) % 12; // hesap yılının ilk ayı; 0 Ocak
const SRK_KIRA = new Set(['THYAO', 'PGSUS']); // uzun uçak kiraları borç sayılır, oran bu yüzden yüksek çıkar
const srkCip = (y, c) => `<em class="srk-c ${c}">${y}</em>`; // a lehine, s aleyhine, u dikkat, n bilgi
const srkGit = (k, b, h, ic, cls) => `<a class="${cls}" href="#arastir/${k}/${b}" data-act="srkGit" data-h="${h}">${ic}</a>`;

/* ---------- 1) Bir bakışta: altı satır, her satır kendi bölümüne gider ---------- */
function srkYer(k, alan) { // BIST 30 içinde ucuz (−1), ortada (0), pahalı (1); banka bankalarla kıyaslanır
  const q = SRK.v[k]; if (!q || !q[alan]) return null; const V = (q.g === 'b' ? Object.keys(SRK.v).filter((a) => SRK.v[a].g === 'b' && SRK.v[a][alan]) : srkB30((x) => x[alan])).map((a) => SRK.v[a][alan]).sort((a, b) => a - b);
  const alt = V.filter((x) => x < q[alan]).length, n = V.length; return n < 6 ? null : alt < n / 3 ? -1 : alt >= n * 2 / 3 ? 1 : 0;
}
const srkOrt = (q, alan) => (q.g === 'b' ? ['bankaların ortancası', SRK.ort[`${alan}b`]] : ['BIST 30 ortancası', SRK.ort[alan]]);
function srkKarSoz(q) { // yılların gidişi: [cümle, etiket, renk]
  const Y = q.y.filter((x) => x[1] !== null), T = q.o[0]; if (T === null || !Y.length) return null; const L = [...Y, ['son 12 ay', T]], v = L.map((x) => x[1]), n = L.length, tepe = v.indexOf(Math.max(...v)), son = Y[Y.length - 1];
  if (T <= 0) return ['Son 12 ayda zarar etti', 'zararda', 's'];
  if (tepe <= n - 3 && v.slice(tepe).every((x, i, a) => !i || x < a[i - 1])) return [`${srkYilEk(L[tepe][0], 'den')} beri her yıl azaldı`, 'geriliyor', 's'];
  if (n >= 4 && v[n - 3] > 0 && v[n - 3] < v[n - 2] && v[n - 2] < v[n - 1] * 0.98) return [`${srkYilEk(L[n - 3][0], 'den')} beri artıyor`, 'artıyor', 'a'];
  if (son[1] <= 0) return [`${srkYilEk(son[0], 'de')} zarardaydı, son 12 ayda kâr etti`, 'toparladı', 'a'];
  const c = T / son[1] - 1, a = Math.abs(c) * 100; return Math.abs(c) < 0.1 ? [`Son 12 ayda ${son[0]} düzeyinde`, 'yatay', 'n'] : [T / son[1] >= 2 ? `Son 12 ayda ${srkYilEk(son[0], 'in')} ${nf(T / son[1] >= 10 ? 0 : 1).format(T / son[1])} katı` : `Son 12 ayda ${srkYilEk(son[0], 'e')} göre %${nf(0).format(a)} ${c > 0 ? 'arttı' : 'azaldı'}`, c > 0 ? 'artıyor' : 'geriliyor', c > 0 ? 'a' : 's'];
}
const srkAralik = (a, b) => { const x = parseIso(a), y = parseIso(b); return a === b ? kisaTarih(a) : x.getMonth() === y.getMonth() ? `${x.getDate()}–${y.getDate()} ${AYLAR[x.getMonth()]}` : `${kisaTarih(a)} – ${kisaTarih(b)}`; }; // 2–6 Mart
const srkOnce = (n) => (n >= 12 ? `${nf(0).format(n / 7)} hafta` : `${n} gün`);
function srkSirada(q) { // sıradaki bilanço: { d, gun, son, kac (gün), kesin (günü şirket KAP'ta duyurdu), enGec, ar (tahminin aralığı), gecti }
  const s = q.s; if (!s) return null; const b = bugunIso(), g0 = s[1] ? `${Number(s[1].slice(0, 4)) + 1}${s[1].slice(4).replace('-02-29', '-02-28')}` : null, g1 = g0 && !isGunu(parseIso(g0)) ? sonrakiIsGunu(g0) : g0, kesin = !!s[3], enGec = !kesin && !!s[2] && (!g1 || g1 > s[2]), g = kesin ? s[3] : enGec ? s[2] : g1, kac = g ? grGun(g) - grGun(b) : null; // geçen yıl geç açıklayan için KAP'ın son günü
  const kay = (n) => { const d = parseIso(g); d.setDate(d.getDate() + n); return iso(d); }; let ar = null; if (g && !kesin && !enGec && s[5]) { const a = kay(-s[5]), u = kay(s[5]); ar = [a < b ? b : a, s[2] && u > s[2] ? s[2] : u]; if (ar[1] < b) ar = null; }
  return { d: s[0], gun: g, son: s[2] || null, kac, kesin, enGec, ar, gecti: kac !== null && kac < 0 };
}
function srkBakis(k) {
  const v = ARS.v[k], q = SRK && SRK.v[k], O = arsOylar(k), u = O.filter((x) => x[2]).length, p = arsSon(v), L = [];
  L.push(['bugun', 'arsHal', 'Yön', `${O.length} göstergenin ${u ? `${arsSayi(u, 'si')} yukarı diyor` : 'hiçbiri yukarı demiyor'}`, ...(p >= 80 ? ['güçlü', 'a'] : p <= 20 ? ['zayıf', 's'] : ['karışık', 'n'])]);
  if (q) {
    const yer = srkYer(k, 'fk'), [ad, ort] = srkOrt(q, 'fk');
    if (q.fk) L.push(['sirket', 'srkDeger', 'Fiyatı', q.fk > 50 ? `Yıllık kârının ${srkSy(q.fk)} katı; kârı çok küçük` : `Yıllık kârının ${srkSy(q.fk)} katı, ${ad} ${srkSy(ort)}`, ...(yer === -1 ? ['ucuz', 'a'] : yer === 1 ? ['pahalı', 's'] : ['ortada', 'n'])]);
    else if (q.pd) L.push(['sirket', 'srkDeger', 'Fiyatı', `${q.o[0] !== null && q.o[0] <= 0 ? 'Kârı yok' : 'Son 12 ayı eksik'}, özkaynağının ${nf(2).format(q.pd)} katı`, ...(q.o[0] !== null && q.o[0] <= 0 ? ['kâr yok', 's'] : ['eksik', 'n'])]);
    const z = srkKarSoz(q); if (z) L.push(['sirket', 'srkKar', 'Kârı', ...z]);
  }
  if (v.z) { const [t, d] = v.z; L.push(['gecmis', 'srkGercek', 'Gerçekte', t > -1 && d > -1 ? 'TL ile de dolarla da zirvesinde' : t > -1 ? `TL zirvesinde, dolar zirvesinin %${-d} altında` : `TL zirvesinin %${-t}, dolar zirvesinin %${-d} altında`, ...(d > -10 ? ['yakın', 'a'] : d <= -20 && t > -10 ? ['zirve değil', 'u'] : d <= -40 ? ['uzak', 's'] : ['orta', 'n'])]); }
  if (v.k && v.k.g && v.k.dd) { const n = Object.keys(ARS.v).filter((a) => ARS.v[a].b === 30 && ARS.v[a].k).length, s = v.k.sr, dd = -v.k.dd[0]; L.push([kimVar(k) ? 'kimlik' : 'bugun', kimVar(k) ? 'kimHuy' : 'srkAlsam', 'Riski', s <= n / 3 ? `Günlük sakin, ama %${dd} düştüğü dönem var` : `${s <= n * 2 / 3 ? 'Günlük oynaması orta' : 'Günlük oynak'}, %${dd} düştüğü dönem var`, ...(s > n * 2 / 3 ? ['oynak', 'u'] : dd >= 60 ? ['derin düşer', 'u'] : s <= n / 3 ? ['sakin', 'a'] : ['orta', 'n'])]); }
  const s = q && srkSirada(q);
  if (s) L.push(['sirket', 'srkBil', 'Sıradaki', s.gun && !s.gecti ? `${arsBuyuk(srkBilAd(s.d))}, ${s.kesin ? `${kisaTarih(s.gun)} (duyuruldu)` : s.enGec ? `en geç ${kisaTarih(s.gun)}` : `tahminen ${s.ar ? srkAralik(...s.ar) : kisaTarih(s.gun)}`}` : `${arsBuyuk(srkBilAd(s.d))}${s.son ? `, son gün ${kisaTarih(s.son)}` : ''}`, s.gecti || s.kac === null ? 'bekleniyor' : s.kac === 0 ? 'bugün' : `${s.kac} gün`, s.kac !== null && s.kac <= 7 ? 'u' : 'n']);
  const not = `<p>Her satır, kartın ilgili bölümünün tek cümlelik özetidir; dokununca oraya gider.</p>${bks('Yön', 'göstergeler', '', 'en az %80 yukarı: güçlü, en çok %20: zayıf')}${bks('Fiyatı', 'F/K', '', 'BIST 30 içinde en ucuz üçte bir: ucuz, en pahalı üçte bir: pahalı. Banka bankalarla kıyaslanır')}${bks('Kârı', 'son yıllar', '', 'enflasyondan arındırılmış; %10’dan küçük fark yatay sayılır')}${bks('Gerçekte', 'dolarla', '', 'temettü dahil en yüksek kapanıştan bugüne: %10’dan az aşağıda yakın, %40’tan çok aşağıda uzak')}${bks('Riski', 'oynaklık, düşüş', '', 'son 2 yılın günlük oynaması ve 2010’dan beri en derin düşüş')}<p>Etiketler bilgi verir, al ya da sat demez.</p>`;
  return `${kb('Bir bakışta', { i: bi('srk_bakis', 'Bu satırlar ne?', not) })}<div class="srk-b">${L.map(([b, h, ad, m, c, r]) => srkGit(k, b, h, `<span>${ad}</span><b>${m}</b>${srkCip(c, r)}`, 'srk-r')).join('')}</div>${q ? '' : `<div class="note" style="margin-top:10px">${SRK ? 'Bu şirketin bilançosu henüz okunmadı.' : SRK_YOK ? 'Kâr, fiyat ve bilanço satırları şimdi inemedi.' : 'Şirket rakamları yükleniyor.'}</div>`}`;
}
const srkBilAd = (d) => { const [y, c] = d.split('/'); return c === '4' ? `${y} yıllık bilançosu` : `${y} ${c}. çeyrek bilançosu`; };

/* ---------- 2) Lehine ve aleyhine: sabit kurallar, puan yok ---------- */
function srkTart(k) { // { a: [cümle], s: [cümle] }; önce şirket, sonra fiyat, sonra risk
  const v = ARS.v[k], q = SRK && SRK.v[k], a = [], s = [], ek = (iyi, m) => (iyi ? a : s).push(m), G = SRK && SRK.g12, h = v.g12, M = D.market;
  if (q) {
    const z = srkKarSoz(q), T = q.o[0], c = q.q && srkDeg(q.q[0], q.q[1]), st = srkSatDeg(q);
    const zr = T !== null && T <= 0, yy = zr ? -1 : z && z[2] === 'a' ? 1 : z && z[2] === 's' ? -1 : 0, ym = !yy ? '' : zr ? `Son 12 ayda ${srkPr(-T, q)} zarar etti` : z[1] === 'toparladı' ? z[0] : `Kârı ${z[0].charAt(0).toLocaleLowerCase('tr-TR')}${z[0].slice(1)}`; // yılların gidişi
    const cy = c ? c[1] : 0, cm = c ? `son çeyrekte ${/kâr|zarar/.test(c[0]) ? c[0] : `kârı ${c[0]}`}` : '', gy = `geçen yılın aynı çeyreğine göre${q.t === 'd' ? ', dolarla' : ''}`; // son çeyrek
    if (yy && yy === cy && !zr) ek(yy > 0, `${ym}; ${z[1] === 'toparladı' ? cm : cm.replace('son çeyrekte kârı', 'son çeyrekte de')} (${gy})`);
    else { if (yy) ek(yy > 0, ym); if (cy && !(zr && q.q[0] <= 0)) ek(cy > 0, `${arsBuyuk(cm)} (${gy})`); }
    if (srkPay(q)) ek(false, `${srkPaySoz(q)}; her yıl tekrarlamayabilir`);
    if (st) { const r = q.q[2] / q.q[3] - 1; if (r >= 0.05) ek(true, `Satışı ${q.t === 'd' ? 'dolarla' : 'enflasyondan arındırınca'} da büyüyor: son çeyrekte %${nf(0).format(r * 100)}`); else if (r <= -0.05) ek(false, `Satışı ${q.t === 'd' ? 'dolarla' : 'enflasyon düşülünce'} küçülüyor: son çeyrekte %${nf(0).format(-r * 100)}`); }
    const y = srkYer(k, 'fk'), [ad, ort] = srkOrt(q, 'fk'); if (y) ek(y < 0, `Kârına göre ${y < 0 ? 'ucuz' : 'pahalı'}: F/K ${srkSy(q.fk)}, ${ad} ${srkSy(ort)}`);
    if (q.nb !== null && q.nb !== undefined) { if (q.nb <= 0) ek(true, 'Kasasındaki para borcundan fazla'); else if (q.nb >= 3) ek(false, `Borcu yüksek${SRK_KIRA.has(k) ? ' (uçak kiraları dahil)' : ''}: ana işinden bir yılda kazandığının ${srkSy(q.nb)} katı`); } else if (q.bz) ek(false, 'Borcu var ama ana işinden para kazanmıyor');
  }
  if (h !== null && h !== undefined && G) { // 12 ay: BIST100'e göre 10 puan ve fazlası, PPF'ye göre her fark
    const x = h - G[0] >= 10 ? 1 : h - G[0] <= -10 ? -1 : 0, y = h >= G[1] ? 1 : -1, X = pct(G[0], 0), N = pct(G[1], 0);
    if (x === y) ek(x > 0, x > 0 ? `12 ayda ${pct(h, 0)}: BIST100'ü (${X}) de PPF'yi (${N}) de geçti` : `12 ayda ${pct(h, 0)}: BIST100'ün (${X}) de PPF'nin (${N}) de gerisinde`);
    else { if (x) ek(x > 0, `BIST100'den ${x > 0 ? 'güçlü' : 'zayıf'}: 12 ayda ${pct(h, 0)}, BIST100 ${X}`); ek(y > 0, `12 ayda ${y > 0 ? "PPF'yi geçti" : "PPF'nin gerisinde"}: ${pct(h, 0)}, PPF ${N}`); }
  }
  const p = arsSon(v); if (p >= 80) ek(true, `Göstergelerin %${p}'${sayiEk(p, 'si')} yukarı diyor`); else if (p <= 20) ek(false, p ? `Göstergelerin yalnız %${p}'${sayiEk(p, 'si')} yukarı diyor` : 'Göstergelerin hiçbiri yukarı demiyor');
  if (v.x && M) { if (v.x.r2 >= 40) ek(M.ok, `Borsa ${M.ok ? 'güçlü' : 'zayıf'} ve hareketinin %${v.x.r2}'${sayiEk(v.x.r2, 'si')} borsadan geliyor`); else if (!M.ok && v.x.r2 < 25) ek(true, `Borsa zayıf, ama hareketinin yalnız %${v.x.r2}'${sayiEk(v.x.r2, 'si')} borsadan geliyor`); }
  if (v.k && v.k.g) { const n = 30, sr = v.k.sr; const g = nf(1).format(v.k.g[1]), dd = v.k.dd ? -v.k.dd[0] : 0; if (sr > n * 2 / 3) ek(false, `Oynak: ayda bir gün %${g} ya da daha fazla oynuyor${dd >= 60 ? `, tepesinden %${dd} düştüğü dönem var` : ''}`); else { if (sr <= n / 3) ek(true, `Sakin hisselerden: ayda bir gün %${g} oynuyor`); if (dd >= 60) ek(false, `Tepesinden %${dd} düştüğü dönem var`); } }
  const td = typeof tedbirBul === 'function' && tedbirBul(k); if (td && td.lv >= 1) ek(false, `Borsa İstanbul tedbiri var: ${TEDBIR_ADI[td.lv].toLocaleLowerCase('tr-TR')}`);
  return { a, s };
}
/* Kâr, satış, değer ve borç geçmişte işe yaradı mı? Araştırma EK 71 (Aralık 2026): KAP'ta 2016'dan beri açıklanan 18.840 rapor, yayımlandıkları günden sonra kullanıldı.
   Mart 2017 – Ağustos 2026 arasında her ay sonu en çok işlem gören 100 hisse; sonraki 3 ayda iki grubun ortalama farkı (puan). F/K, PD/DD ve borçta en düşük üçte bir ile en yüksek üçte bir. */
const SRK_SN = { rapor: 18840, b30: 1.9, L: [ // ad, fark, 2017–21, 2022–26, önde olduğu ayların yüzdesi
  ['Kârı artan', 3.6, 0.4, 6.7, 63], ['Satışı büyüyen', 2.5, -1.7, 7.1, 57], ['F/K’sı düşük', 2.1, -0.8, 5.1, 62], ['PD/DD’si düşük', 1.4, 2.2, 0.6, 55], ['Kâr eden', 0.9, -1.7, 3.7, 56], ['Borcu az', -1.5, -1.7, -1.4, 42]] };
function srkSinav() {
  const p = (v) => `${v < 0 ? '−' : '+'}${nf(1).format(Math.abs(v))}`, K = SRK_SN.L[0];
  return `<details class="nb-dn" data-kat="srksn"${ACIK.srksn ? ' open' : ''}><summary>Geçmişte hangisi işe yaradı?</summary><div><div class="small sub" style="margin-bottom:8px">KAP'taki ${num(SRK_SN.rapor)} raporla baktık. 2017'den beri her ay sonu en çok işlem gören 100 hisse karşıtlarıyla kıyaslandı: örneğin kârı artanlar, gerileyenlerle. Rakam, sonraki 3 ayda kaç puan fazla kazandırdıkları; altındakiler 2021'e dek ve sonrası.</div>${mrCb(SRK_SN.L.map((x) => [`${x[0]}<small>önce ${p(x[2])}, sonra ${p(x[3])}</small>`, x[1], x[1] < 0 ? 'var(--dn)' : 'var(--up)']), p)}<p class="small sub" style="margin:10px 0 0">En tutarlısı kâr artışı: ayların ${arsInde(K[4], '%')} önde, şansla açıklaması zor. Ama farkın çoğu 2022'den sonra oluştu ve en büyük 30 hissede ${nf(1).format(SRK_SN.b30)} puana iniyor. Az borçlu olmak öne geçirmedi.</p></div></details>`;
}
function srkTartKart(k) {
  const { a, s } = srkTart(k), L = (ad, c, i, X, bos) => `<div class="srk-t ${c}"><h3>${ad}</h3>${X.length ? X.map((m) => `<p><i aria-hidden="true">${i}</i><span>${m}</span></p>`).join('') : `<p class="bos"><i aria-hidden="true">–</i><span>${bos}</span></p>`}</div>`;
  const not = `<p>Bütün hisselere aynı kurallar uygulanır; bir madde, ölçüsü eşiği geçerse kendiliğinden yazılır. Eşikte kalan şey iki tarafa da yazılmaz.</p><p><b>Hangisi işe yaradı?</b> Kâr, satış, değer ve borcun geçmişteki sonucu kartın altındaki listede. Son 12 ayın gücü ve son bilançonun kârı, İvme'nin al sat kuralına giren iki ölçü. Göstergelerin çoğunluğu, sonraki 3 ayı BIST 30’da anlatamadı.</p><p>Maddelerin sayısı da bir şey söylemez: bir tek neden, öbürlerinin hepsinden ağır basabilir.</p>`;
  return `<div class="card" id="srkTart">${kb('Lehine ve aleyhine', { i: bi('srk_tart', 'Bu maddeler nasıl seçiliyor?', not) })}${L('Lehine', 'a', '+', a, 'Ölçülen şeylerde lehine bir işaret yok.')}${L('Aleyhine', 's', '−', s, 'Ölçülen şeylerde aleyhine bir işaret yok.')}<div class="note" style="margin-top:12px">Puan vermez, al ya da sat demez. İki tarafı görüp kendin tartarsın.</div>${srkSinav()}</div>`;
}

/* ---------- 3) Alsam ne olur? ---------- */
const srkTutar = () => { const x = Number(store.get('arsTutar', 10000)); return x > 0 && x <= 1e9 ? x : 10000; };
const srkTl = (x) => `${num(Math.abs(x) >= 1000 ? Math.round(x / 10) * 10 : Math.round(x))} TL`;
function srkAlsamIc(k) {
  const v = ARS.v[k], q = v.k, T = srkTutar(), kom = ayar.kom(), lot = Math.floor(T / (v.p * (1 + kom))), hr = lot * v.p, y = ppfYillik(), O = [];
  if (!lot) return `<div class="note">Bu tutar bir lot almaya yetmiyor: ${k} ${arsFy(v.p)} TL.</div>`;
  O.push(bks('Alacağın', `${num(lot)} lot`, '', `${num(hr)} TL, alış masrafı ${num(hr * kom)} TL`));
  if (q && q.g) O.push(bks('Sıradan bir gün', `±${srkTl(hr * q.g[0] / 100)}`, '', `günde %${nf(1).format(q.g[0])}`), bks('Ayda bir gün', `±${srkTl(hr * q.g[1] / 100)}`, 'am', `%${nf(1).format(q.g[1])} ya da daha fazla`));
  if (q && q.dd) O.push(bks('Geçmişteki en kötü dönem', `−${srkTl(-hr * q.dd[0] / 100)}`, 'dn', `${kimAy(q.dd[1])} – ${kimAy(q.dd[2])}, %${-q.dd[0]} düştü; ${q.dd[3] ? `tepesini ${kimSure(q.dd[1], q.dd[3])} sonra gördü` : 'tepesini hâlâ görmedi'}`));
  O.push(bks("PPF'de kalsa bir yılda", `+${srkTl(T * y / 100)}`, 'up', `bugünkü faiz sürerse, vergi sonrası %${nf(0).format(y)}`), bks("PPF'yi yakalaması için", `${arsFy(v.p * (1 + y / 100) * (1 + kom) / (1 - kom))} TL`, '', `bir yıl içinde bu fiyata çıkmalı (temettüsüz); bugün ${arsFy(v.p)}`));
  const pf = pfOku(), V = degerleme(pf), el = pf.holdings.find((x) => x.code === k);
  if (V.toplam > 0) { const var_ = el ? el.lot * v.p : 0, pay = (hr + var_) / V.toplam * 100; O.push(bks('Portföyündeki payı', `%${nf(pay < 10 ? 1 : 0).format(pay)}`, pay > ayar.tavan() * 100 ? 'am' : '', `${el ? 'elindekiyle birlikte; ' : ''}hisse yarıya inse portföyün %${nf(1).format(pay / 2)} geriler${pay > ayar.tavan() * 100 ? `. İvme tek hisseye en çok %${nf(0).format(ayar.tavan() * 100)} ayırır` : ''}`)); }
  return O.join('');
}
function srkAlsamKart(k) {
  const not = '<p>Yazdığın tutar bugünkü kapanıştan bu hisseye konsaydı ne kadar oynardı? Rakamlar geçmişte olanlar: sıradan gün ve ayda bir gün son 2 yıldan, en kötü dönem 2010’dan beri.</p><p>«PPF’yi yakalaması için» satırı, paranın bir yıl PPF’de durmasıyla başa baş geldiği fiyat. Alış ve satış masrafı içinde, temettü değil.</p><p>Emir değildir; portföyüne bir şey yazmaz.</p>';
  return `<div class="card" id="srkAlsam">${kb('Alsam ne olur?', { i: bi('srk_alsam', 'Nasıl hesaplandı?', not) })}<label class="srk-in"><span>Tutar</span><input class="in" id="srkTl" data-k="${k}" type="text" inputmode="numeric" autocomplete="off" value="${num(srkTutar())}" aria-label="Kaç TL'lik alsam"><b>TL</b></label><div id="srkAlS">${srkAlsamIc(k)}</div></div>`;
}

/* ---------- 4) Karar defterim: bugün neden, ne olursa vazgeçerim; sonra ne oldu ---------- */
const SRK_KD = { izle: 'İzliyorum', al: 'Aldım', gec: 'Almadım' }, SRK_KM = { izle: 'izlemeye aldın', al: 'aldığını yazdın', gec: 'almadığını yazdın' };
const srkKarar = () => { const x = store.get('arsKarar', null); return Array.isArray(x) ? x.filter((q) => q && q.i && typeof q.k === 'string' && /^\d{4}-\d\d-\d\d$/.test(q.t)) : []; }, srkKararYaz = (L) => store.set('arsKarar', L);
function srkSonuc(x) { // karar gününden bugüne (kapandıysa o güne): { h, x, n } yüzde
  const A = ARS_SER[x.k] || (ARS && ARS.v[x.k] ? arsIste(x.k) : null); if (!A || !A.x) return null; const bul = (g) => { let i = A.t.length - 1; while (i > 0 && A.t[i] > g) i--; return i; }, a = bul(grGun(x.t)), b = x.kt ? bul(grGun(x.kt)) : A.t.length - 1;
  return { h: (A.c[b] / A.c[a] - 1) * 100, x: (A.x[b] / A.x[a] - 1) * 100, n: (Math.exp(A.n[b] - A.n[a]) - 1) * 100, gun: A.t[b] - A.t[a] };
}
function srkUclu(x) {
  const r = srkSonuc(x); if (!r) return `<div class="small sub">${ARS && ARS.v[x.k] ? 'Sonuç hesaplanıyor…' : 'Bu hisse artık BIST 100’de değil, sonucu izlenemiyor.'}</div>`; if (r.gun < 1) return '<div class="small sub">Sonuç, bundan sonraki ilk kapanışta başlar.</div>';
  return `<div class="srk-3">${[[x.k, r.h], ['BIST100', r.x], ['PPF', r.n]].map(([a, v]) => `<div>${a}<b class="${kzSinif(v)}">${pct(v)}</b></div>`).join('')}</div>`;
}
function srkKayit(x, liste = false) { // tek karar; liste: Defterim'de kodu da yazar
  const kapat = SRK_KP === x.i, p = x.p ? `${arsFy(x.p)} TL iken` : '';
  return `<div class="srk-k${x.kt ? ' bit' : ''}"><div class="srk-ku">${liste ? `<a class="code" href="#arastir/${x.k}">${x.k}</a>` : ''}${srkCip(SRK_KD[x.d] || SRK_KD.izle, x.d === 'al' ? 'a' : x.d === 'gec' ? 'n' : 'u')}<small>${arsGun(x.t)}</small></div><p>${p} ${SRK_KM[x.d] || SRK_KM.izle}.${x.ne ? ` <b>Neden:</b> ${esc(x.ne)}` : ''}</p>${x.vaz ? `<p><b>Vazgeçme şartın:</b> ${esc(x.vaz)}</p>` : ''}
    <div class="srk-ka">${x.kt ? `${arsGunDen(x.t)} ${gunEk(x.kt, 'e')} kadar` : 'O günden beri'}</div>${srkUclu(x)}${x.ders ? `<p><b>Ne öğrendin:</b> ${esc(x.ders)}</p>` : ''}${!x.kt && x.bak ? `<p class="small sub">${x.bil ? `${arsBuyuk(srkBilAd(x.bil))} gelince yeniden bakacaksın.` : `Yeniden bakma günün ${trTarih(x.bak)}.`}</p>` : ''}
    ${kapat ? `<textarea class="in ars-n" id="srkDers" rows="2" maxlength="400" placeholder="Ne öğrendin? İstersen boş bırak." aria-label="Ne öğrendin?"></textarea>` : ''}<div class="ars-dg">${x.kt ? '' : kapat ? `<button class="btn sm" data-act="srkKapat" data-i="${x.i}">Kararı kapat</button><button class="btn ghost sm" data-act="srkKapSor" data-i="0">Vazgeç</button>` : `<button class="btn ghost sm" data-act="srkKapSor" data-i="${x.i}">Kararı kapat</button>`}${kapat ? '' : `<button class="btn ghost sm" data-act="srkSil" data-i="${x.i}">Sil</button>`}</div></div>`;
}
function srkForm(k) {
  const f = SRK_F, s = srkVar(k) && srkSirada(SRK.v[k]), S = [['1', 'Bir ay sonra'], ['3', 'Üç ay sonra'], ...(s && s.gun && !s.gecti ? [['b', `Bilanço gelince (${s.kesin ? '' : s.enGec ? 'en geç ' : 'tahminen '}${s.ar ? srkAralik(...s.ar) : kisaTarih(s.gun)})`]] : []), ['', 'Hatırlatma istemem']];
  return `<div class="srk-f">${arsSeg('srkD', Object.entries(SRK_KD), f.d, 'Kararın', 'ars-s')}<label>Neden ilgileniyorum?<textarea class="in ars-n" data-srkf="ne" rows="2" maxlength="400" placeholder="Örneğin: kârına göre ucuz, petrol düşüyor">${esc(f.ne)}</textarea></label><label>Ne olursa vazgeçerim?<textarea class="in ars-n" data-srkf="vaz" rows="2" maxlength="400" placeholder="Örneğin: iki çeyrek üst üste kârı düşerse">${esc(f.vaz)}</textarea></label><label>Ne zaman yeniden bakayım?<select class="in" data-srkf="bak">${S.map(([v, a]) => `<option value="${v}"${v === f.bak ? ' selected' : ''}>${a}</option>`).join('')}</select></label><div class="ars-dg"><button class="btn" data-act="srkYaz" data-k="${k}">Deftere yaz</button><button class="btn ghost" data-act="srkVaz">Vazgeç</button></div></div>`;
}
function srkKararKart(k) {
  const L = srkKarar().filter((x) => x.k === k).sort((a, b) => b.i - a.i), ac = L.filter((x) => !x.kt), kp = L.filter((x) => x.kt), n = arsNot()[k] || '', form = SRK_F && SRK_F.k === k;
  const not = `<p>Kararını verdiğin gün nedenini ve hangi şartta vazgeçeceğini yaz. Aylar sonra sonucu bilirken, o gün ne düşündüğünü doğru hatırlamak zordur; defter bunun için var.</p><p>Her kaydın altında hissenin, BIST100’ün ve PPF’nin o günden beri değişimi görünür. Almadıklarını da yaz: kaçırdığını sandığın hissenin PPF’yi geçip geçmediğini görürsün.</p><p>Portföy kaydı değildir. Yalnız bu telefonda ve aldığın yedekte durur.</p>`;
  return `<div class="card" id="srkKarar">${kb('Karar defterim', { i: bi('srk_karar', 'Neden yazayım?', not) })}${ac.map((x) => srkKayit(x)).join('')}${form ? srkForm(k) : `${ac.length ? '' : `<div class="small sub">Bugün neden ilgilendiğini yaz; sonra ne olduğunu yanında gör.</div>`}<button class="btn ghost sm" style="margin-top:12px" data-act="srkAc" data-k="${k}">Karar yaz</button>`}
    ${kp.length ? `<details class="nb-dn" data-kat="srkkp"${ACIK.srkkp ? ' open' : ''}><summary>Kapanan ${kp.length} karar</summary><div>${kp.map((x) => srkKayit(x)).join('')}</div></details>` : ''}
    <label class="srk-n">Serbest notum<textarea class="in ars-n" id="arsNotIn" data-k="${k}" maxlength="1500" rows="3" placeholder="${k} için aklında tutmak istediklerin" aria-label="${k} notum">${esc(n)}</textarea></label><div class="note" style="margin-top:8px">Yazdıkça saklanır. Yalnız bu telefonda ve aldığın yedekte durur.</div></div>`;
}
function srkKararlar() { // Defterim sekmesi: bütün kararlar
  const L = srkKarar().sort((a, b) => !!a.kt - !!b.kt || b.i - a.i), S = L.map((x) => [x, srkSonuc(x)]).filter((x) => x[1] && x[1].gun >= 1), al = S.filter(([x]) => x.d === 'al'), ob = S.filter(([x]) => x.d !== 'al');
  const oz = [[al, 'aldım dediğin '], [ob, al.length ? 'öbür ' : '']].filter(([X]) => X.length).map(([X, ad], i) => { const g = X.filter(([, r]) => r.h > r.n).length; return `${ad}${X.length} kararın ${g ? arsInde(g) : 'hiçbirinde'} ${i ? '' : "hisse PPF'yi "}geç${g ? 'ti' : 'medi'}`; }).join(', ');
  return `<div class="card" id="srkKararlar">${kb('Hisse kararların', { sag: L.length ? `${L.length} kayıt` : '' })}${L.length ? `${oz ? `<div class="small sub" style="margin-bottom:6px">${arsBuyuk(oz)}.</div>` : ''}${L.map((x) => srkKayit(x, true)).join('')}` : '<div class="small sub">Henüz karar yazmadın. Bir hissenin kartını açıp «Karar yaz»a dokun: neden ilgilendiğini ve ne olursa vazgeçeceğini yaz, sonra ne olduğunu burada gör.</div>'}</div>`;
}
function srkHatirlat() { // Bugün: yeniden bakma günü gelen karar
  const b = bugunIso(), geldi = (q) => (q.bil && SRK && SRK.v[q.k] ? SRK.v[q.k].r[2] >= q.bil : q.bak <= b); // bilançoyu bekleyen karar, rapor KAP'a düşünce gelir
  const x = srkKarar().filter((q) => !q.kt && q.bak && geldi(q)).sort((p, q) => (p.bak < q.bak ? -1 : 1))[0]; if (!x) return '';
  return `<div class="card" id="srkHat">${kb(x.bil ? `${x.k}: beklediğin bilanço geldi` : `${x.k}: yeniden bakma günü`)}<div class="small sub">${trTarih(x.t)} günü ${SRK_KM[x.d] || SRK_KM.izle}.${x.ne ? ` Nedenin: «${esc(x.ne)}».` : ''}${x.vaz ? ` Vazgeçme şartın: «${esc(x.vaz)}».` : ''} Hâlâ geçerli mi?</div><div class="grid2" style="margin-top:12px"><a class="btn sm" href="#arastir/${x.k}">Kartı aç</a><button class="btn ghost sm" data-act="srkErtele" data-i="${x.i}">Bir ay sonra sor</button></div></div>`;
}

/* ---------- 5) Şirket ne kazanıyor? ---------- */
function srkCubuk(L, yaz, renk, etiket) { // [[üst etiket, alt etiket, değer, vurgulu]]; sıfırın altı kırmızı
  const W = 326, n = L.length, v = L.map((x) => (x[2] === null ? 0 : x[2])), mx = Math.max(0, ...v), mn = Math.min(0, ...v), H = 104, Y = (x) => 16 + (mx - x) / (mx - mn || 1) * (H - (mn < 0 ? 32 : 16)), g = W / n, w = Math.min(44, g * 0.66), alt = H + (mn < 0 ? 4 : 0);
  return `<svg class="srk-g" viewBox="0 0 ${W} ${alt + 32}" width="100%" role="img" aria-label="${etiket}"><line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" style="stroke:var(--cizgi)"/>${L.map(([a, b, x, on], i) => { const m = (i + 0.5) * g, y0 = Y(0), y1 = Y(x === null ? 0 : x), h = Math.max(1.5, Math.abs(y1 - y0)); return `${x === null ? '' : `<rect x="${(m - w / 2).toFixed(1)}" y="${(x >= 0 ? y0 - h : y0).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" style="fill:${x < 0 ? 'var(--dn)' : on ? 'var(--txt)' : renk}"/>`}<text x="${m.toFixed(1)}" y="${(x === null ? y0 - 5 : x >= 0 ? y0 - h - 5 : y0 + h + 13).toFixed(1)}" class="srk-gv" text-anchor="middle">${x === null ? '–' : yaz(x)}</text><text x="${m.toFixed(1)}" y="${alt + 14}" class="eks${on ? ' on' : ''}" text-anchor="middle">${a}</text>${b ? `<text x="${m.toFixed(1)}" y="${alt + 28}" class="eks" text-anchor="middle">${b}</text>` : ''}`; }).join('')}</svg>`;
}
function srkKarKart(k) {
  const q = SRK.v[k], yil = SRK_GOR === 'yil' || !q.c.length, L = (i) => (yil ? [...q.y.map((x) => [x[0], '', x[1 + i], 0]), ['son', '12 ay', q.o[i], 1]] : q.c.map((x, n) => [AY3[Number(x[0].slice(5, 7)) - 1], !n || x[0].slice(5, 7) === '03' || (n && x[0].slice(0, 4) !== q.c[n - 1][0].slice(0, 4)) ? x[0].slice(0, 4) : '', x[1 + i], n === q.c.length - 1 ? 1 : 0]));
  const T = q.o[0], z = srkKarSoz(q), Y = q.y.filter((x) => x[1] !== null), tp = Y.length ? Y.reduce((a, b) => (b[1] > a[1] ? b : a)) : null, c = q.q && srkDeg(q.q[0], q.q[1]), st = srkSatDeg(q), sv = srkSat(q), dv = q.t === 'd' ? 'dolarla' : 'enflasyon düşülünce';
  const kucuk = Math.max(...L(0).map((x) => Math.abs(x[2] || 0))) < 0.9995, yaz = (x) => (kucuk ? `${x < 0 ? '−' : ''}${nf(0).format(Math.abs(x) * 1000)}` : srkSy(x)), kS = Math.max(...L(1).map((x) => Math.abs(x[2] || 0))) < 0.9995, yazS = (x) => (kS ? nf(0).format(x * 1000) : srkSy(x));
  const ne = T === null ? 'Son 12 ayın kârı hesaplanamadı: bir dönemin raporu eksik.' : T <= 0 ? `Son 12 ayda ${srkPr(-T, q)} zarar etti.` : `Son 12 ayda ${srkPr(T, q)} kazandı.${tp && tp[1] > T * 1.1 ? ` En iyi yılı ${tp[0]}: ${srkPr(tp[1], q)}.` : z && z[2] === 'a' ? z[1] === 'toparladı' ? ` ${z[0].split(',')[0]}.` : (/^Son 12 ayda /.test(z[0]) ? ` Bu, ${z[0].replace('Son 12 ayda ', '').replace(' arttı', ' fazla')}.` : ` Kârı ${z[0]}.`) : ''}`;
  const cey = `${srkAy(q.r[3])} çeyreğinde`, gy = 'geçen yılın aynı çeyreği', ks = c && { 'zarardan kâra geçti': `${cey} kâr etti; ${gy}nde zarardaydı`, 'kârdan zarara döndü': `${cey} zarar etti; ${gy}nde kârdaydı`, 'zararı büyüdü': `${cey} zararı, ${gy}ne göre büyüdü`, 'zararı azaldı': `${cey} zararı, ${gy}ne göre azaldı` }[c[0]];
  const neden = c ? `${ks || `${cey} kârı, ${gy}ne göre ${dv} ${c[0]}`}${st ? `; satışı ${ks ? `${dv} ` : ''}${st[0]}` : ''}.` : '';
  const ben = T !== null && T <= 0 ? 'Zarar eden şirkette fiyat, bugünkü kâra değil düzelme beklentisine dayanır; beklenti bozulursa düşüş sert olur.' : c && c[1] ? `2017'den beri son çeyrek kârı ${c[1] > 0 ? 'artan hisseler, gerileyenlerden sonraki 3 ayda' : 'gerileyen hisseler, artanların sonraki 3 ayda'} ortalama ${nf(1).format(SRK_SN.L[0][1])} puan ${c[1] > 0 ? 'fazla kazandırdı' : 'gerisinde kaldı'}; ayların ${arsInde(100 - SRK_SN.L[0][4], '%')} tersi oldu. ${c[1] > 0 ? 'Kâr artarken fiyat yerinde sayıyorsa hisse ucuzluyor demektir.' : 'Kâr düşerken fiyat yükseliyorsa hisse pahalanıyor demektir.'}` : 'Fiyat uzun vadede kârın peşinden gider. Kâr düşerken fiyat yükseliyorsa hisse pahalanıyor demektir.';
  const para = q.t === 'd' ? 'Şirket defterini dövizle tutuyor. Her çeyreğin TL kârı, o çeyreğin ortalama dolar kuruyla dolara çevrildi; şirketin kendi dolar rakamından biraz farklı olabilir.' : q.t === 'e' ? 'Şirket enflasyon muhasebesi uyguluyor: raporundaki rakam o günün parasıyla. Hepsi TÜFE ile bugünkü paraya getirildi, yani yıllar birbiriyle kıyaslanabilir.' : 'Bankalar, sigortalar ve aracı kurumlar enflasyon muhasebesi uygulamıyor. Rakamlar, dönemin ortalama fiyat düzeyinden TÜFE ile bugünkü paraya getirildi.';
  const not = `<p>${para}</p><p>Kâr, ana ortaklığın payına düşen net kâr. Son 12 ay, son dört çeyreğin toplamı.${sv ? ` Satış, raporun «Hasılat» satırı${q.g === 'h' ? '; finans kolunun geliri de içinde' : ''}.` : ''}</p><p>TÜFE ${srkAy(`${SRK.tufe.son}-01`)} ayına kadar. Kaynak: şirketin KAP'taki finansal raporları.</p>`;
  return `<div class="card" id="srkKar">${kb('Şirket ne kazanıyor?', { i: bi('srk_kar', 'Rakamlar hangi parayla?', not), sag: `milyar ${srkBi(q)}`.replace(/^milyar/, kucuk ? 'milyon' : 'milyar') })}${ucSatir(ne, neden, ben)}${q.c.length ? arsSeg('srkGor', [['yil', 'Yıllar'], ['cey', 'Çeyrekler']], yil ? 'yil' : 'cey', 'Dönem', 'ars-s') : ''}<h3 class="kim-a">Net kâr</h3>${srkCubuk(L(0), yaz, 'var(--yan)', `${k} net kârı`)}${!sv ? '' : `<h3 class="kim-a">Satış${kS !== kucuk ? `, ${kS ? 'milyon' : 'milyar'} ${srkBi(q)}` : ''}</h3>${srkCubuk(L(1), yazS, 'var(--mut)', `${k} satışı`)}`}
    <div class="note" style="margin-top:10px">${q.t === 'd' ? 'Dolarla' : 'Bugünkü parayla'}. ${srkHy(q) && Y.length ? `Hesap yılı ${AYLAR[srkHy(q)]} ayında başlıyor: ${Y[Y.length - 1][0]}, ${AYLAR[srkHy(q)]} ${Y[Y.length - 1][0]} – ${AYLAR[(srkHy(q) + 11) % 12]} ${Number(Y[Y.length - 1][0]) + 1} demek. ` : ''}Son rapor: ${srkDonem(q.r[2])}, ${arsGun(q.r[1].slice(0, 10))}. <a href="https://www.kap.org.tr/tr/Bildirim/${Number(q.r[0])}" target="_blank" rel="noopener">KAP'ta aç</a></div></div>`;
}

/* ---------- 6) Pahalı mı, ucuz mu? ---------- */
function srkDegerKart(k) {
  const q = SRK.v[k], F = srkB30((x) => x.fk).map((a) => [a, Math.log(SRK.v[a].fk)]), P = srkB30((x) => x.pd).map((a) => [a, Math.log(SRK.v[a].pd)]), icinde = (L, x) => (L.some((y) => y[0] === k) || !x ? L : [...L, [k, Math.log(x)]]), y = srkYer(k, 'fk'), [ad, of] = srkOrt(q, 'fk'), op = srkOrt(q, 'pd')[1], z = srkKarSoz(q);
  const ne = q.fk ? `Şirketin tamamı bugün ${srkSy(q.pp)} milyar TL. Bu, bir yıllık kârının ${srkSy(q.fk)} katı; ${ad} ${srkSy(of)}.${q.fk > 50 ? ' Oranın büyüklüğü, kârın çok küçük kalmasından.' : ''}` : `Şirketin tamamı bugün ${srkSy(q.pp)} milyar TL. Son 12 ayda ${q.o[0] !== null && q.o[0] <= 0 ? 'zarar ettiği için F/K hesaplanmaz' : 'kârı hesaplanamadığı için F/K yok'}; özkaynağının ${nf(2).format(q.pd)} katı.`;
  const neden = 'Yatırımcı kârın büyüyeceğini düşünürse çok, düşeceğini ya da riskin arttığını düşünürse az öder.', ben = !q.fk ? 'Kârı olmayan şirkette ucuz ya da pahalı demek zor; önce zararın azalıp azalmadığına bak.' : q.fk > 50 ? 'Kâr bu kadar küçükken F/K bir şey söylemez; kârın eski düzeyine dönüp dönmediğine bak.' : srkPay(q) ? `${srkPaySoz(q)}. Bu kadar yüksek pay çoğu kez satıştan değil; değerleme, iştirak, vergi ya da enflasyon muhasebesi kazancından gelir ve her yıl tekrarlamaz. F/K bu yüzden ucuz görünebilir.` : y === -1 ? `Düşük F/K tek başına al demek değil: kâr azalırsa aynı fiyat pahalı kalır.${z && z[1] === 'geriliyor' ? ` ${k} için bu risk var, kârı geriliyor.` : ''}` : y === 1 ? 'Yüksek fiyat, kârın hızla büyümesi beklentisini içinde taşır. Büyüme yavaşlarsa kâr artsa bile fiyat düşebilir.' : 'Kârına göre ne ucuz ne pahalı; kararı fiyat değil, kârın gidişi belirler.';
  const not = `<p><b>F/K</b> (fiyat / kâr): şirketin piyasa değeri, son 12 ayın net kârına bölünür. 7 demek, bugünkü kârla paranın 7 yılda dönmesi demek.</p><p><b>PD/DD</b> (piyasa değeri / özkaynak): 1'in altı, piyasanın şirkete defterindeki özkaynaktan az değer biçtiğini gösterir.</p><p><b>Net borç / FAVÖK</b>: borçtan kasadaki para düşülür, ana işten bir yılda kazanılana bölünür. 3'ün üstü yüksek sayılır. Uçak gibi uzun kiralamalar da borçtur, bu yüzden havayollarında yüksek çıkar. Banka, sigorta ve finans kolu olan şirketlerde hesaplanmaz.</p><p>Şeritteki her nokta bir BIST 30 hissesi, büyük olan bu hisse. ${q.t === 'd' ? 'Defterini dövizle tuttuğu için iki taraf da dolara çevrildi.' : 'Kâr, son bilançonun parasıyla.'} Başka sitelerdeki oranlar küçük farklar gösterebilir.</p><p><b>Geçmişte işe yaradı mı?</b> F/K'sı en düşük üçte bir, en yüksek üçte birden 3 ayda ortalama ${nf(1).format(SRK_SN.L[2][1])} puan fazla kazandırdı; ama 2022'den sonra, öncesinde fark yoktu. PD/DD'si düşük olanlar daha sık öne geçti, kazanç farkı küçük kaldı (${nf(1).format(SRK_SN.L[3][1])} puan).</p>`;
  const nb = q.nb === null || q.nb === undefined ? '' : q.nb <= 0 ? bks('Net borç', 'yok', 'up', 'kasasındaki para borcundan fazla') : bks('Net borç / FAVÖK', srkSy(q.nb), q.nb >= 3 ? 'dn' : '', `${q.nb >= 3 ? 'yüksek' : q.nb >= 2 ? 'orta' : 'düşük'}${SRK_KIRA.has(k) ? ', uçak kiraları dahil' : ''}`);
  return `<div class="card" id="srkDeger">${kb('Pahalı mı, ucuz mu?', { i: bi('srk_deger', 'F/K, PD/DD ne demek?', not) })}${ucSatir(ne, neden, ben)}${q.fk ? kimSerit('Fiyat / kâr (F/K)', srkSy(q.fk), k, icinde(F, q.fk), 'ucuz', 'pahalı') : ''}${q.pd ? kimSerit('Fiyat / özkaynak (PD/DD)', nf(2).format(q.pd), k, icinde(P, q.pd), 'ucuz', 'pahalı') : ''}${bks(q.g === 'b' ? 'Bankaların ortancası' : 'BIST 30 ortancası', `F/K ${srkSy(of)}`, '', `PD/DD ${nf(2).format(op)}`)}${q.g === 'b' ? bks('BIST 30 ortancası', `F/K ${srkSy(SRK.ort.fk)}`, '', `PD/DD ${nf(2).format(SRK.ort.pd)}`) : ''}${nb}${!nb && q.bz ? bks('Net borç', 'var', 'dn', 'ana işinden para kazanmıyor (FAVÖK eksi)') : ''}</div>`;
}

/* ---------- 7) Bilanço günleri ---------- */
function srkBilKart(k) {
  const q = SRK.v[k], b = v0(q.b), s = srkSirada(q), kt = b && b.m && b.o ? b.m / b.o : null;
  const x = q.s || [], gy = x[1] ? `geçen yıl ${kisaTarih(x[1])} günü açıklandı` : '';
  const once = x[6] >= 2 && x[7] ? ` Günü genelde ${srkOnce(x[7])} önce KAP'ta duyuruyor; duyurunca burada yazar.` : x[6] === 0 ? ' Bu şirket günü önceden duyurmuyor.' : '', son = s && s.son && !s.enGec ? ` Son gün ${kisaTarih(s.son)}.` : '';
  const [gun, et, yazi] = !s ? [] : s.kesin ? [kisaTarih(s.gun), 'şirket duyurdu', `Günü KAP'taki «Finansal Takvim» bildiriminden. <a href="https://www.kap.org.tr/tr/Bildirim/${x[4]}" target="_blank" rel="noopener">Duyuruyu aç</a>`]
    : s.gecti ? [null, '', `${gy ? `${arsBuyuk(gy)}; bu yıl henüz gelmedi.` : 'Henüz gelmedi.'}${son}`]
    : s.enGec ? [kisaTarih(s.gun), 'son gün', `${gy ? `${arsBuyuk(gy)}.` : ''}${once}`] : s.gun ? [s.ar ? srkAralik(...s.ar) : kisaTarih(s.gun), 'tahmin', `${arsBuyuk(gy)}${s.ar ? `; tahmin bu hissede genelde ${x[5]} gün şaşıyor` : ''}.${son}${once}`] : [null, '', `Tarihi henüz belli değil.${once}`];
  const ust = s ? `<div class="srk-s"><b>${arsBuyuk(srkBilAd(s.d))}</b>${s.kac === null ? '' : srkCip(s.gecti ? 'her gün gelebilir' : s.kac === 0 ? 'bugün' : `${s.kac} gün`, s.kac <= 7 ? 'u' : 'n')}${gun ? `<span class="srk-gn">${gun}<i${s.kesin ? ' class="on"' : ''}>${et}</i></span>` : ''}<small>${yazi.trim()}</small></div>` : '';
  if (!b || !b.L.length) return ust ? `<div class="card" id="srkBil">${kb('Bilanço günleri')}${ust}<div class="note">Geçmiş bilanço günü sayısı, tepkisini ölçmeye yetmiyor.</div></div>` : '';
  const ne = kt === null ? `Yalnız ${b.n} bilançosu var; tepkisini ölçmeye yetmez.` : kt >= 1.3 ? `Bilanço günü sıradan bir günün ${nf(1).format(kt)} katı oynuyor: ortanca %${nf(1).format(b.m)}, sıradan günde %${nf(1).format(b.o)}.` : 'Bilanço günü bu hissede özel bir gün değil: sıradan günlerden belirgin fazla oynamıyor.';
  const neden = kt === null ? '' : `2016'dan beri ${b.n} bilançonun ${arsInde(b.y)} BIST100'ü geçti, ${arsInde(b.n - b.y)} geride kaldı.`, ben = kt === null ? '' : kt >= 1.3 ? 'Bilançodan hemen önce almak, hangi yöne olacağını bilmeden bu oynamaya girmek demek.' : 'Bilanço tarihi, alış gününü seçmek için bir neden değil.';
  const not = `<p>Raporun KAP'ta yayımlandığı saate bakıldı. İşlem günü 18.00'den önce çıktıysa o gün, sonra çıktıysa sonraki işlem günü sayıldı. Rakam, hissenin o günkü değişiminden BIST100'ün değişimi çıkarılınca kalan.</p><p>Bütün BIST 100'de ${num(SRK.ort.bn)} bilançoya baktık: bilanço günü sıradan bir günün ${nf(1).format(SRK.ort.bk)} katı oynadı, hisselerin ${arsInde(SRK.ort.by, '%')} BIST100'ü geçti (sıradan günde ${arsInde(SRK.ort.bs, '%')}).</p><p>Sıradaki gün: şirket KAP'ta «Finansal Takvim» yayımladıysa oradan alınır${SRK.ort.dn ? `; son iki yılda böyle duyurulan ${num(SRK.ort.dn)} günün ${SRK.ort.dt === SRK.ort.dn ? 'hepsinde' : arsInde(SRK.ort.dt)} rapor o gün ya da o gece geldi` : ''}. Yayımlamadıysa geçen yılın aynı dönemine bakan tahmindir${SRK.ort.t2 ? `; BIST 100'de bu tahminlerin %${SRK.ort.t2}'${sayiEk(SRK.ort.t2, 'si')} 2 gün, %${SRK.ort.t7}'${sayiEk(SRK.ort.t7, 'si')} bir hafta içinde tuttu` : ''}. Son gün KAP'ın takvimindendir.</p>`;
  return `<div class="card" id="srkBil">${kb('Bilanço günleri', { i: bi('srk_bil', 'Nasıl ölçüldü?', not) })}${ust}${ucSatir(ne, neden, ben)}<h3 class="kim-a">Son ${b.L.length} bilançoda BIST100'e göre</h3>${mrCb(b.L.slice().reverse().map((x) => [`${srkDonem(x[4])}<small>${kisaTarih(x[0])} ${x[0].slice(0, 4)}</small>`, x[1], x[1] < 0 ? 'var(--dn)' : 'var(--up)']), (v) => kimPc(v))}</div>`;
}
const v0 = (b) => (b ? { n: b[0], m: b[1], o: b[2], y: b[3], L: b[4] } : null);

/* ---------- 8) Fiyatın gerçek hâli (Geçmiş) ---------- */
let SRK_KUR = null; // { t: gün, u: dolar/TL, g: gram altın }
function srkKurAl() { // gram ve ons serisinden doların seyri; hazır değilse indirir
  if (SRK_KUR && SRK_KUR.x === ARS) return SRK_KUR; const G = arsIste('GRAM'), O = arsIste('ONS'); if (!G || !O) return null;
  const b = new Map(Array.from(O.t, (t, i) => [t, O.c[i]])), t = [], u = [], g = []; G.t.forEach((d, i) => { const o = b.get(d); if (o) { t.push(d); u.push(G.c[i] / o * 31.1035); g.push(G.c[i]); } }); return SRK_KUR = { x: ARS, t, u, g };
}
const srkEs = (t, T, V) => { let j = 0; return Array.from(t, (d) => { while (j < T.length - 1 && T[j + 1] <= d) j++; return T[j] <= d ? V[j] : NaN; }); }; // her güne ondan önceki son değer
function srkTufeGun(t) { // günlük fiyat düzeyi, son açıklanan ay = 1; aylar ortalarından birleştirilir
  const E = SRK.tufe, [y0, m0] = E.bas.split('-').map(Number), T = E.v.map((_, i) => grGun(`${y0 + Math.floor((m0 - 1 + i) / 12)}-${String((m0 - 1 + i) % 12 + 1).padStart(2, '0')}-15`)), son = E.v[E.v.length - 1];
  let j = 0; return Array.from(t, (d) => { if (d < T[0]) return NaN; while (j < T.length - 1 && T[j + 1] <= d) j++; const a = E.v[j], b = E.v[Math.min(j + 1, T.length - 1)], f = j < T.length - 1 ? (d - T[j]) / (T[j + 1] - T[j]) : 0; return Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * f) / son; });
}
const SRK_PBL = [['tl', 'TL'], ['usd', 'Dolar'], ['gr', 'Gram altın'], ['tufe', 'Enflasyon']];
function srkGercekKart(k) {
  const A = ARS_SER[k], K = srkKurAl(); if (!A) return ''; if (!K) return arsBekle(ARS_HAL.ONS === 'hata' ? 'ONS' : 'GRAM', 'Dolar ve altın fiyatları'); if (!SRK) return srkBekle();
  const n = A.c.length - 1, y10 = A.t[n] - 3652, i0 = Math.max(0, A.t.findIndex((d) => d >= y10)), t = A.t, u = srkEs(t, K.t, K.u), g = srkEs(t, K.t, K.g), e = srkTufeGun(t);
  const C = Array.from(A.c), D_ = { tl: C, usd: C.map((c, i) => c / u[i]), gr: C.map((c, i) => c / g[i]), tufe: C.map((c, i) => c / e[i]) }, say = (d) => { let m = -1; for (let i = 0; i <= n; i++) if (isFinite(d[i]) && (m < 0 || d[i] > d[m])) m = i; return [m, (d[n] / d[m] - 1) * 100]; };
  const pb = SRK_PB, d = D_[pb], [tp, uz] = say(d), kat = (x) => x[n] / x[i0], yl = (t[n] - t[i0]) / 365.25, I = arsSeyrek(i0, n + 1), tt = I.map((i) => t[i]), bir = { tl: 'TL', usd: 'dolar', gr: 'gram', tufe: 'TL' }[pb], og = Math.max(...I.map((i) => (isFinite(D_.gr[i]) ? D_.gr[i] : 0))) < 0.1 ? 3 : 2, yz = (v) => (pb === 'gr' ? nf(v < 0.1 ? 3 : 2).format(v) : arsFy(v)), ad = { tl: 'TL', usd: 'dolarla', gr: 'gram altınla', tufe: 'bugünkü parayla' }[pb];
  const [, zt] = say(D_.tl), [, zu] = say(D_.usd), kg = kat(D_.gr), sure = yl >= 9.9 ? '10 yılda' : `${nf(1).format(yl)} yılda`, kY = (x) => `${nf(x >= 10 ? 0 : x >= 0.095 ? 1 : 2).format(x)} kat`;
  const ne = zt > -5 && zu < -15 ? `TL ile zirvesine yakın, ama dolarla zirvesinin %${nf(0).format(-zu)} altında.` : zt < -5 && Math.abs(zt - zu) < 8 ? `TL ile de dolarla da zirvesinin altında: %${nf(0).format(-zt)} ve %${nf(0).format(-zu)}.` : `TL zirvesinin %${nf(0).format(Math.abs(zt))}, dolar zirvesinin %${nf(0).format(Math.abs(zu))} altında.`;
  const ben = `${arsBuyuk(sure)} gram altın${kg >= 1.05 ? `ı da geçti: aynı parayla altın alandan ${nf(1).format(kg)} kat önde` : kg <= 0.95 ? `ın gerisinde kaldı: aynı parayla altın alan, hisse alandan ${nf(1).format(1 / kg)} kat önde` : ' ile başa baş kaldı'}.`;
  const not = `<p>TL değer kaybettikçe her fiyat kendiliğinden yükselir. Aynı hisseyi dolara, gram altına ya da enflasyona bölünce geriye gerçek değişim kalır.</p><p>Fiyat temettü dahildir: eski fiyatlar, sonradan ödenen temettü kadar aşağı çekilir. Bu yüzden eski tavan fiyatlar ekranda hatırladığından düşük görünebilir.</p><p>Enflasyon TÜFE ile, ${srkAy(`${SRK.tufe.son}-01`)} ayına kadar. Dolar, gram altının ons altına bölünmesiyle bulunan günlük kur.</p>`;
  return `<div class="card" id="srkGercek">${kb('Fiyatın gerçek hâli', { i: bi('srk_gercek', 'Neden dolar ve altın?', not) })}${ucSatir(ne, 'Enflasyon yükseldikçe TL fiyatı da yükselir; gerçek kazancı görmek için dolara, altına ya da enflasyona bölmek gerekir.', ben)}${arsSeg('srkPb', SRK_PBL, pb, 'Fiyatın birimi', 'ars-s ars-4')}${grCiz('srkg', { t: tt, S: [{ v: I.map((i) => (isFinite(d[i]) ? d[i] : null)), renk: pb === 'gr' ? 'var(--gold)' : 'var(--txt)', w: 2 }], log: pb === 'tl', y: (v) => (pb === 'gr' ? nf(og).format(v) : arsYEks(v)), x: arsXe(tt, 'hep'), H: 150, oku: (q) => { const i = I[q]; return `<span>${i === n ? 'Bugün' : arsGun(kdIso(t[i]))}</span><b>${isFinite(d[i]) ? yz(d[i]) : '–'}</b><span>${bir}</span>`; }, etiket: `${k} fiyatı, ${ad}` })}
    <div class="small sub" style="margin-top:6px">${uz > -0.5 ? `Bugün ${ad} en yüksek yerinde.` : `${arsBuyuk(ad)} zirvesi ${arsGun(kdIso(t[tp]))}; bugün %${nf(0).format(-uz)} altında.`}</div><h3 class="kim-a">${arsBuyuk(sure)} kaç katına çıktı?</h3><div class="srk-3 dort">${[['TL', D_.tl], ['Dolar', D_.usd], ['Gram altın', D_.gr], ['Enflasyon düşülünce', D_.tufe]].map(([a, x]) => `<div>${a}<b class="${x === D_.tl ? '' : kat(x) >= 1.05 ? 'up' : kat(x) <= 0.95 ? 'dn' : ''}">${isFinite(kat(x)) ? kY(kat(x)) : '–'}</b></div>`).join('')}</div></div>`;
}

/* ---------- bölümler ---------- */
function srkSekme(k) {
  if (!SRK) return srkBekle();
  if (!srkVar(k)) return '<div class="card"><div class="small sub">Bu şirketin finansal raporları henüz okunmadı. Motor her akşam birkaç şirketi ekliyor.</div></div>';
  return srkKarKart(k) + srkDegerKart(k) + srkBilKart(k);
}
const srkFiyat = (k) => { const v = ARS.v[k], gun = v.t || ARS.t; return `<div class="ars-f"><b>${arsFy(v.p)}</b><span>TL</span><span class="${v.d > 0.004 ? 'up' : v.d < -0.004 ? 'dn' : ''}">${pct(v.d, 2)}</span><small>${gun === D.dataDate ? 'kapanış' : `${kisaTarih(gun)} kapanışı`}</small></div>`; };
const srkUst = (k) => `<div class="card" id="srkBakis">${srkFiyat(k)}${srkBakis(k)}</div>${srkTartKart(k)}${srkAlsamKart(k)}${srkKararKart(k)}`; // Bugün bölümünün başı

/* ---------- dokunma ---------- */
function srkYerine(id, n = 0) { // bölüm çizilince karta iner; fiyat dosyası iniyorsa kart gelene kadar bekler
  const h = document.getElementById(id); if (!h) { if (n < 40 && /^#arastir/.test(location.hash)) setTimeout(() => srkYerine(id, n + 1), 150); return; }
  window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 64, behavior: AZ_HAREKET() ? 'auto' : 'smooth' }); h.classList.add('srk-bak'); setTimeout(() => h.classList.remove('srk-bak'), 1300);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act^="srk"]'); if (!b) return; const act = b.dataset.act, k = b.dataset.k, no = Number(b.dataset.i); if (!ARS && act !== 'srkErtele') return; // hatırlatma Bugün'de durur, kartlar daha inmemiş olabilir
  switch (act) {
    case 'srkGit': setTimeout(() => srkYerine(b.dataset.h), 80); return; // bağlantı kendi açılır; geri tuşu bu satıra döndürür
    case 'srkYeniden': SRK_YOK = false; srkYukle(); break;
    case 'srkGor': SRK_GOR = b.dataset.v; break;
    case 'srkPb': SRK_PB = b.dataset.v; break;
    case 'srkAc': SRK_F = { k, d: 'izle', ne: '', vaz: '', bak: '3' }; break;
    case 'srkVaz': SRK_F = null; break;
    case 'srkD': if (SRK_F) SRK_F.d = b.dataset.v; break;
    case 'srkYaz': {
      if (!SRK_F) return; if (!SRK_F.ne.trim() && !SRK_F.vaz.trim()) return toast('Önce nedenini yaz'); const L = srkKarar(), s = srkVar(k) && srkSirada(SRK.v[k]), g = bugunIso(), ay = (n) => { const d = parseIso(g); d.setMonth(d.getMonth() + n); return iso(d); };
      L.push({ i: Math.max(0, ...L.map((x) => x.i)) + 1, k, t: g, p: ARS.v[k].p, d: SRK_F.d, ne: SRK_F.ne.trim(), vaz: SRK_F.vaz.trim(), ...(SRK_F.bak === 'b' && s ? { bil: s.d } : {}), bak: SRK_F.bak === 'b' && s && s.gun ? sonrakiIsGunu(s.ar ? s.ar[1] : s.gun) : SRK_F.bak === '1' || SRK_F.bak === '3' ? ay(Number(SRK_F.bak)) : null }); srkKararYaz(L.slice(-300)); SRK_F = null; toast('Deftere yazıldı'); break;
    }
    case 'srkKapSor': SRK_KP = no; break;
    case 'srkKapat': { const L = srkKarar(), x = L.find((q) => q.i === no), t = document.getElementById('srkDers'); if (!x) return; x.kt = bugunIso(); x.ders = t ? t.value.trim() : ''; SRK_KP = 0; srkKararYaz(L); toast('Karar kapandı'); break; }
    case 'srkSil': srkKararYaz(srkKarar().filter((q) => q.i !== no)); toast('Kayıt silindi'); break;
    case 'srkErtele': { const L = srkKarar(), x = L.find((q) => q.i === no); if (!x) return; const d = parseIso(bugunIso()); d.setMonth(d.getMonth() + 1); x.bak = iso(d); delete x.bil; srkKararYaz(L); toast('Bir ay sonra yeniden sorulacak'); break; }
    default: return;
  }
  ciz();
});
document.addEventListener('input', (e) => {
  const el = e.target; if (!el || !el.dataset) return;
  if (el.dataset.srkf && SRK_F) { SRK_F[el.dataset.srkf] = el.value; return; }
  if (el.id === 'srkTl' && ARS) { const n = sayiOku(el.value); if (n > 0 && n <= 1e9) { store.set('arsTutar', Math.round(n)); arsParca('srkAlS', () => srkAlsamIc(el.dataset.k)); } }
});
document.addEventListener('change', (e) => { const el = e.target; if (el && el.id === 'srkTl') el.value = num(srkTutar()); else if (el && el.dataset && el.dataset.srkf && SRK_F) SRK_F[el.dataset.srkf] = el.value; });
