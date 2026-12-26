/* Fikir defteri (#fikir): al sat kuralını daha iyi yapabilecek fikirler, sınav sonuçları ve 15 günlük kontrol.
   Veri: fikir.json. Fikirler ayın 1'i ve 16'sındaki taramadan, sınav sonuçları 3 ayda bir sinav/sinav.py'den, kontrol satırları sinav/kontrol.py'den gelir.
   Yalnız gösterir; listeyi ve kararları değiştirmez. Kural yalnız kullanıcının onayıyla, konuşularak değişir. */
'use strict';

let FK = null, FK_SEC = -1; // FK: fikir.json; FK_SEC: haritada seçili nokta
const fkUygula = (x) => { if (!x || !Array.isArray(x.L) || !x.L.length || !Array.isArray(x.E)) return false; FK = x; return true; };
fkUygula(store.get('fikir', null));
fetch('fikir.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { const eski = FK && JSON.stringify(FK); if (x && fkUygula(x)) { store.set('fikir', x, true); if (JSON.stringify(x) !== eski && window.BM_CIZ && !document.querySelector('#bk') && /^(#(bugun|fikir)(\/|$)|$)/.test(location.hash)) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });

const FK_ALAN = { masraf: 'Masraf', emir: 'Emir', risk: 'Risk', sira: 'Sıralama', piyasa: 'Borsa ölçütü', para: 'Boştaki para' };
const FK_OLCUT = { K1: 'Fark yeterince büyük', K2: 'Karar günü değişince de iyi', K3: '2018 öncesinde de sonrasında da bozmuyor', K4: 'Ayar biraz değişince de iyi', K5: 'Masraf ve gecikmeye dayanıyor', K6: 'Şans ya da tek olay değil', K7: 'En kötü yılı ağırlaştırmıyor', K8: 'En iyi yılı çıkınca da bozmuyor' };
const FK_SINAV = ['03-24', '06-24', '09-24', '12-24']; // 3 ayda bir
const fkI = (x) => (x === null || x === undefined ? '–' : Math.abs(x) < 0.05 ? '0' : `${x > 0 ? '+' : '−'}${nf(1).format(Math.abs(x))}`);
const fkR = (x) => (x === null || x === undefined || Math.abs(x) < 0.05 ? 'sub' : x > 0 ? 'up' : 'dn');
const fkGun = (t) => `${kisaTarih(t)}${t.slice(0, 4) === bugunIso().slice(0, 4) ? '' : ` ${t.slice(0, 4)}`}`;
const fkKontrolGunu = () => { const b = bugunIso(), g = Number(b.slice(8)); return g < 16 ? `${b.slice(0, 8)}16` : iso(new Date(Number(b.slice(0, 4)), Number(b.slice(5, 7)), 1)); };
const fkSinavGunu = () => { const b = bugunIso(), y = Number(b.slice(0, 4)); return [...FK_SINAV.map((x) => `${y}-${x}`), `${y + 1}-${FK_SINAV[0]}`].find((x) => x > b); };
const fkSay = (d) => FK.L.filter((r) => d.includes(r.d)).length;
const fkSinanan = () => FK.E.reduce((a, g) => a + g[1].length, 0) + FK.L.filter((r) => fkSonuc(r) && r.d !== 'sende').length;
const fkSonuc = (r) => r.s || r.h || null; // s: sınavın sonucu, h: başka hesabın sonucu
const fkKaynak = (u) => (u ? `<p class="fk-ky">Kaynak: ${[].concat(u).map((x) => `<a class="dn-l" href="${esc(x)}" target="_blank" rel="noopener">${esc(x.split('/')[2].replace(/^www\./, ''))}</a>`).join(' ')}</p>` : '');
const fkNasil = () => nasil('fkNasil', `Her fikir, 2010’dan bugüne mevcut kuralla yan yana çalıştırılır. Karar günü 22 ayrı güne kaydırılır ve ortalaması alınır; böylece tek bir günün şansı sonucu belirlemez. Emirler gerçekçidir: tavanda kapanan hisse alınamaz, tabanda kapanan satılamaz, her işlemden %0,2 masraf düşülür.</p><p><b>Geçmesi için</b> ya yılda en az 1 puan fazla kazandırması ya da getiriyi bozmadan en derin düşüşü en az 3 puan azaltması gerekir. Bunu karar günlerinin çoğunda, iki ayrı dönemde, ayarı biraz değişince, masraf iki katına çıkınca ve emir bir gün gecikince de sürdürmeli; tek yıla, tek olaya ya da şansa dayanmamalıdır.</p><p>Tanım ve ölçüt, sonuç görülmeden yazılır ve sonra değiştirilmez. Geçen fikir önce en az 12 ay parasız denenir. Testte yalnız bugün işlem gören hisseler var, borsadan çıkanlar yok; bu yüzden getirinin kendisine değil farka bakılır. Yatırım tavsiyesi değildir.`, 'Nasıl sınanıyor?');

/* ---------- bir fikrin ayrıntısı ---------- */
const fkEski = (r) => !!(FK.kural && r.s && r.s.t <= FK.kural.t); // kâr şartından önceki kurala göre sınandı
const fkTaban = (r) => (fkEski(r) ? FK.kural.eski : FK.sinav);
function fkAralik(r) { // karar gününe göre en kötü–en iyi: mevcut kural ve fikir aynı ölçekte
  const m = r.yk ? FK.kural.a : (fkTaban(r) || {}).a, a = r.yk || (r.s && r.s.a); if (!m || !a) return ''; const lo = Math.floor(Math.min(m[0], a[0]) - 1), hi = Math.ceil(Math.max(m[1], a[1]) + 1), x = (v) => (v - lo) / (hi - lo) * 100;
  const s = (ad, q, c) => `<div class="fk-a"><span>${ad}</span><span class="fk-ac"><i class="${c}" style="left:${x(q[0]).toFixed(1)}%;width:${(x(q[1]) - x(q[0])).toFixed(1)}%"></i></span><b>%${Math.round(q[0])}–${Math.round(q[1])}</b></div>`;
  return `<div class="fk-as"><small>Karar gününe göre yıllık reel getiri: en kötü ve en iyi gün</small>${s('Mevcut', m, '')}${s('Bu fikir', a, 'y')}</div>`;
}
function fkIc(r) {
  const s = r.s, q = fkSonuc(r);
  return `<p>${esc(r.f)}</p>${r.n ? `<p><b>${['bekliyor', 'veri'].includes(r.d) ? 'Neden işe yarayabilir?' : r.d === 'sende' ? 'Neden şimdi?' : 'Neden denendi?'}</b> ${esc(r.n)}</p>` : ''}${q ? `${bks('Yıllık getiri farkı', `${fkI(q.g)} puan`, fkR(q.g), 'enflasyondan arındırılmış')}${bks('En derin düşüş', q.d === null || Math.abs(q.d) < 0.15 ? 'aynı' : `${nf(1).format(Math.abs(q.d))} puan ${q.d > 0 ? 'az' : 'çok'}`, Math.abs(q.d) < 0.15 ? '' : fkR(q.d), fkTaban(r) ? `${fkEski(r) ? 'o günkü' : 'mevcut'} kuralda ${yuzde(Math.abs(fkTaban(r).d))}` : '')}` : ''}${r.y ? `<p>${esc(r.y)}</p>` : ''}${r.sn ? `<p>${esc(r.sn)}</p>` : ''}
    ${s ? `${r.id === 'uc-parca' || (fkTaban(r) && fkTaban(r).a && s.a && (s.a[1] - s.a[0]) < (fkTaban(r).a[1] - fkTaban(r).a[0]) * 0.6) ? fkAralik(r) : ''}<p class="fk-kb"><b>Sınavın ${8 - s.yok.length} şartını sağladı, ${s.yok.length ? `${s.yok.length} tanesini sağlamadı` : 'hepsi tamam'}</b></p><ul class="fk-k">${Object.entries(FK_OLCUT).map(([k, ad]) => `<li class="${s.yok.includes(k) ? 'yok' : ''}">${ad}</li>`).join('')}</ul><p class="note">${fkGun(s.t)} sınavı. 2018 öncesinde ${fkI(s.g1)}, sonrasında ${fkI(s.g2)} puan; 22 karar gününün ${s.n} tanesinde daha çok kazandırdı.</p>` : ''}${fkKaynak(r.u)}`;
}
const fkKutu = (r) => kt(`fk_${r.id}`, esc(r.ad), fkIc(r));
const fkSatir2 = (ad, alt, g, d, act) => `<button class="fk-r" ${act}><span><b>${ad}</b>${alt ? `<small>${alt}</small>` : ''}</span><span class="${fkR(g)}">${fkI(g)}</span><span class="${fkR(d)}">${fkI(d)}</span></button>`;
const FK_BASLIK = '<div class="fk-r h"><span></span><span>getiri</span><span>düşüş</span></div>';

/* ---------- Fikirler ---------- */
function fkFikirler() {
  const Q = FK.L, sende = Q.filter((r) => r.d === 'sende' || r.sn), sira = Q.filter((r) => r.d === 'bekliyor').concat(Q.filter((r) => r.d === 'veri')), gec = Q.filter((r) => ['gecti', 'umut'].includes(r.d)), den = Q.filter((r) => r.d === 'deneme'), S = D.shadow || {};
  const ad = (n, a, alt) => `<li class="${n ? 'v' : ''}"><i>${n}</i><b>${a}</b><small>${alt}</small></li>`;
  let h = `<div class="card">${kb('Bir fikir nasıl kural olur?')}<ol class="fk-y">${ad(fkSay(['bekliyor', 'veri']), 'Sırada', '15 günde bir tarama')}${ad(gec.length, 'Sınavı geçen', '3 ayda bir sınav')}${ad(den.length, 'Denemede', 'parasız, en az 12 ay')}${ad(fkSay(['kullanimda']), 'Kuralda', 'yalnız onayınla')}</ol>
    <p class="fk-p">Bugüne kadar <b>${fkSinanan()} fikir</b> sınandı, ${fkSay(['kullanimda']) ? `${fkSay(['kullanimda'])} tanesi kurala girdi` : 'hiçbiri kuralın yerini almadı'}. Uygulama kuralı kendiliğinden değiştirmez.</p></div>`;
  if (gec.length) h += `<div class="card">${kb('Onayını bekliyor')}${FK_BASLIK}${gec.map((r) => fkSatir2(esc(r.ad), esc(r.y || r.f), r.s.g, r.s.d, fkKutu(r))).join('')}<div class="note" style="margin-top:10px">Parasız denemeye alınmasını istersen Claude’a yaz. Canlı kural bununla değişmez.</div></div>`;
  if (sende.length) h += `<div class="card">${kb('Karar sende', { i: bi('fkSende', 'Karar sende', '<p>Bunlar al sat kuralını değiştirmez; işlemi nasıl yaptığını değiştirir. Bu yüzden sınavı geçmeleri gerekmez, istediğin gün uygulayabilirsin.</p>') })}${sende.map((r) => { const q = fkSonuc(r), a = r.yk || (r.s && r.s.a), m = r.yk ? FK.kural.a : (fkTaban(r) || {}).a; return `<button class="fk-r fk-s" ${fkKutu(r)}><span><b>${esc(r.ad)}</b><small>${esc(r.k || r.f)}</small></span><span class="${a ? '' : fkR(q.g)}">${a ? `%${Math.round(a[0])}–${Math.round(a[1])}` : fkI(q.g)}<small>${a ? `şimdi %${Math.round(m[0])}–${Math.round(m[1])}` : 'puan, yılda'}</small></span></button>`; }).join('')}</div>`;
  if (sira.length) h += `<div class="card">${kb('Sırada', { sag: `sınav ${fkGun(fkSinavGunu())}` })}${sira.map((r) => `<button class="fk-w" ${fkKutu(r)}><b>${esc(r.ad)}</b><em class="fk-c">${r.d === 'veri' ? 'veri yok' : FK_ALAN[r.a]}</em><small>${esc(r.f)}</small></button>`).join('')}</div>`;
  if (den.length) h += `<div class="card">${kb('Parasız denemede', { sag: S.started ? `${Math.max(1, glAy(S.start, D.dataDate) + 1)}. ay` : S.start ? `${kisaTarih(S.start)} başlıyor` : '' })}${den.map((r) => `<button class="fk-w" ${fkKutu(r)}><b>${esc(r.ad)}</b><small>${esc(r.f)}</small></button>`).join('')}<div class="lnk-d"><a class="lnk" href="#liste/hisse">Denemenin sonuçları</a>${den.some((r) => r.a === 'para') ? '<a class="lnk" href="#altin/akden">Altın denemesi</a>' : ''}</div></div>`;
  const kul = Q.filter((r) => r.d === 'kullanimda'); if (kul.length) h += `<div class="card">${kb('Kurala girenler')}${kul.map((r) => `<button class="fk-w" ${fkKutu(r)}><b>${esc(r.ad)}</b><small>${r.onay ? `${fkGun(r.onay)} günü onayladın. ` : ''}${esc(r.f)}</small></button>`).join('')}</div>`;
  if (typeof arsLink === 'function') h += arsLink('#arastir/dene', 'Kendi kuralını dene', 'Araştır');
  return `${h}<div class="note ky-alt-not">Yeni fikirler ayın 1’i ve 16’sında aranır: araştırmalar, borsa kuralları, vergi ve komisyon.</div><div class="lnk-d fk-n">${fkNasil()}</div>`;
}

/* ---------- Sınananlar ---------- */
const FKM = { W: 326, H: 236, x: [-5, 5], y: [-11, 14] }; // haritanın ölçeği; dışarıda kalan nokta kenara çizilir
function fkNoktalar() {
  const L = FK.E.flatMap((g) => g[1].map((r) => ({ ad: r[0], g: r[2], d: r[3], y: r[4], c: '' }))).concat(FK.L.filter(fkSonuc).map((r) => { const q = fkSonuc(r); return { id: r.id, ad: r.ad, g: q.g, d: q.d, y: r.y || r.f, c: r.d === 'deneme' ? 'de' : ['gecti', 'umut', 'kullanimda'].includes(r.d) ? 'ge' : r.s && FK.sinav && r.s.t === FK.sinav.t ? 'so' : r.s ? '' : 'se' }; })).filter((r) => r.d !== null && r.c !== 'se');
  const X = (v) => (Math.min(FKM.x[1], Math.max(FKM.x[0], v)) - FKM.x[0]) / (FKM.x[1] - FKM.x[0]) * (FKM.W - 16) + 8, Y = (v) => (1 - (Math.min(FKM.y[1], Math.max(FKM.y[0], v)) - FKM.y[0]) / (FKM.y[1] - FKM.y[0])) * (FKM.H - 16) + 8;
  return L.map((r) => ({ ...r, X: X(r.g), Y: Y(r.d), dis: r.g > FKM.x[1] || r.g < FKM.x[0] || r.d > FKM.y[1] || r.d < FKM.y[0] })).concat([{ X: X(0), Y: Y(0), X1: X(1), Xk: X(-0.3), Y3: Y(3) }]);
}
const fkSecYazi = (r) => `<b>${esc(r.ad)}</b><span>getiri <b class="${fkR(r.g)}">${fkI(r.g)}</b>, düşüş <b class="${fkR(r.d)}">${fkI(r.d)}</b></span><small>${esc(r.y || '')}</small>`;
const FK_SECBOS = '<b>Bir noktaya dokun, fikrin adı burada çıksın.</b><small>Sağa gittikçe getiri artar, yukarı çıktıkça en derin düşüş azalır. Yeşil bölge, sınavın yalnız ilk şartı.</small>';
function fkHarita() {
  const N = fkNoktalar(), o = N.pop(), W = FKM.W, H = FKM.H, sira = N.map((r, i) => [r, i]).sort((a, b) => ['', 'so', 'de', 'ge'].indexOf(a[0].c) - ['', 'so', 'de', 'ge'].indexOf(b[0].c));
  if (FK_SEC >= N.length) FK_SEC = -1;
  return `<svg class="fk-h" data-act="fkNokta" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${N.length} fikrin haritası: sağa gittikçe getiri artar, yukarı çıktıkça düşüş azalır">
    <path class="bg" d="M${o.Xk} 1V${o.Y3}H${o.X1}V${H - 1}H${W - 1}V1Z"/><line x1="0" x2="${W}" y1="${o.Y}" y2="${o.Y}"/><line x1="${o.X}" x2="${o.X}" y1="0" y2="${H}"/>
    <text x="6" y="${o.Y + 15}">getirisi az</text><text x="${W - 6}" y="${o.Y + 15}" text-anchor="end">fazla</text><text x="${o.X - 7}" y="15" text-anchor="end">düşüşü az</text><text x="${o.X - 7}" y="${H - 8}" text-anchor="end">düşüşü çok</text>
    ${sira.map(([r, i]) => (r.dis ? `<path data-i="${i}" class="n ${r.c}${i === FK_SEC ? ' on' : ''}" d="${r.g > FKM.x[1] ? `M${r.X - 5} ${r.Y - 5}L${r.X + 4} ${r.Y}L${r.X - 5} ${r.Y + 5}Z` : r.d < FKM.y[0] ? `M${r.X - 5} ${r.Y - 4}L${r.X} ${r.Y + 5}L${r.X + 5} ${r.Y - 4}Z` : `M${r.X + 5} ${r.Y - 5}L${r.X - 4} ${r.Y}L${r.X + 5} ${r.Y + 5}Z`}"/>` : `<circle data-i="${i}" class="n ${r.c}${i === FK_SEC ? ' on' : ''}" cx="${r.X.toFixed(1)}" cy="${r.Y.toFixed(1)}" r="4.6"/>`)).join('')}<circle class="m" cx="${o.X}" cy="${o.Y}" r="6.5"/></svg>
    <div class="nb-l fk-l"><span><i class="m"></i>${FK.kural ? 'önceki kural' : 'mevcut kural'}</span>${fkSay(['kullanimda']) ? '<span><i class="ge"></i>kurala giren</span>' : ''}<span><i></i>önceki sınavlar</span><span><i class="so"></i>son sınav</span><span><i class="de"></i>parasız denemede</span></div><div class="fk-sec" id="fkSec" role="status">${FK_SEC < 0 ? FK_SECBOS : fkSecYazi(N[FK_SEC])}</div>`;
}
function fkSinananlar() {
  const S = FK.sinav, son = S ? FK.L.filter((r) => r.s && r.s.t === S.t) : [], gec = son.filter((r) => ['gecti', 'umut', 'kullanimda'].includes(r.d)).length, kur = son.filter((r) => r.d === 'kullanimda').length, KR = FK.kural, once = FK.L.filter((r) => fkSonuc(r) && !son.includes(r) && !['sende', 'deneme', 'kullanimda'].includes(r.d));
  const sirala = (L) => L.slice().sort((a, b) => fkSonuc(b).g - fkSonuc(a).g), eski = (r, i, g) => fkSatir2(esc(r[0]), esc(r[4]), r[2], r[3], kt(`fke_${g}_${i}`, esc(r[0]), `<p>${esc(r[4])}</p>${bks('Denenen ayar', String(r[1]))}${bks('En iyi ayarın getiri farkı', r[2] === null ? '–' : `${fkI(r[2])} puan`, fkR(r[2]), 'yılda, enflasyondan arındırılmış')}${bks('En iyi ayarın düşüş farkı', r[3] === null ? 'ölçülmedi' : `${fkI(r[3])} puan`, fkR(r[3]), 'artı, daha az düşüş')}`));
  let h = `<div class="card">${kb('Fikir haritası', { i: bi('fkHarita', 'Fikir haritası', `<p>Her nokta sınanmış bir fikir; eski sınavlarda fikrin en iyi ayarı çizildi. Ortadaki halka ${FK.kural ? `${fkGun(FK.kural.t)} gününe kadarki kural` : 'bugünkü kural'}.</p><p>Sağa gittikçe yıllık getiri artar, yukarı çıktıkça en derin düşüş azalır. Kenardaki üçgenler ölçeğin dışında kalanlar.</p><p>Yeşil bölge, sınavın ilk şartını sağlayanların yeri. Oraya girmek yetmez: orada kalıp elenenlerin çoğunun yararı tek yıldan, 2026’daki üç kilitli hisseden geliyordu.</p>`) })}${fkHarita()}</div>`;
  if (S) h += `<div class="card">${kb('Son sınav', { sag: fkGun(S.t) })}<div class="krz-bg"><b>${gec}<small>/${son.length}</small></b><span>${kur && KR ? `fikir senin onayınla kurala girdi. 2010’dan beri yılda reel getiri ${yuzde1(S.g)} yerine ${yuzde1(KR.g)}, en derin düşüş ${yuzde(Math.abs(S.d))} yerine ${yuzde(Math.abs(KR.d))}.` : `${gec ? 'fikir sınavı geçti ya da umut verdi.' : 'fikir geçti. Mevcut kural kalıyor:'} 2010’dan beri yılda reel ${yuzde1(S.g)}, en derin düşüş ${yuzde(Math.abs(S.d))}.`}</span></div>${FK_BASLIK}${sirala(son).map((r) => fkSatir2(esc(r.ad), esc(r.y || ''), r.s.g, r.s.d, fkKutu(r))).join('')}<div class="lnk-d">${fkNasil()}</div></div>`;
  if (once.length) h += grup(katla('fkonce', 'Önceki sınavlar', `${once.length} fikir`, FK_BASLIK + sirala(once).map((r) => fkSatir2(esc(r.ad), `${fkGun(r.s ? r.s.t : r.ilk)}. ${esc(r.y || '')}`, fkSonuc(r).g, fkSonuc(r).d, fkKutu(r))).join('')));
  h += `<div class="bolum"><h2>Daha önce sınananlar</h2></div>${grup(...FK.E.map((g, i) => katla(`fke${i}`, g[0], `${g[1].length} fikir`, FK_BASLIK + g[1].map((r, j) => eski(r, j, i)).join(''))))}`;
  return `${h}<div class="note ky-alt-not">Getiri: yılda kaç puan fazla ya da az kazandırdı. Düşüş: en derin düşüş kaç puan azaldı; eksi, daha derin düşüş demek. ${FK.kural ? `${fkGun(FK.kural.t)} gününe kadarki sınavlar kâr şartından önceki kurala göredir. ` : ''}Ayrıca 276 binden çok bileşim topluca denendi; birincisi parasız denemede izleniyor.</div>`;
}

/* ---------- Kontrol ---------- */
const fkKontrolOz = (K) => { const a = K.L.filter((x) => x.s === 2).length, b = K.L.filter((x) => x.s === 1).length; return a ? [`${a} sorun var`, 'dn'] : b ? [`Sorun yok, ${b} konu izleniyor`, ''] : ['Sorun yok', '']; };
function fkKontrol() {
  const K = FK.kontrol; if (!K || !K.L) return '<div class="card"><div class="small sub">İlk kontrol ayın 1’inde ya da 16’sında yazılacak.</div></div>';
  const [oz, c] = fkKontrolOz(K), gec = Math.round((parseIso(bugunIso()) - parseIso(K.t)) / 864e5) > 20, H = (FK.kontrolGec || []).slice().reverse();
  const satir = (x) => `<li class="s${x.s}"><b>${esc(x.ad)}</b><span>${esc(x.m)}</span></li>`, G = (FK.degisen || []).slice().sort((a, b) => ((a.t || '9') < (b.t || '9') ? -1 : 1));
  return `<div class="card">${kb('Sistem kontrolü', { i: bi('fkKontrol', 'Sistem kontrolü', '<p>On beş günde bir, sistemin yaptığı hesap ayrı yazılmış bir programla ve yeniden indirilen fiyatlarla baştan yapılır. İki sonuç tutmazsa burada ve Bugün ekranında görürsün.</p><p>Vergi, komisyon ve borsa kurallarına haberlerden ve resmî sayfalardan bakılır.</p>'), sag: fkGun(K.t) })}<p class="fk-oz ${c}">${oz}</p><ul class="fk-kl">${K.L.slice().sort((a, b) => b.s - a.s).map(satir).join('')}</ul>${gec ? '<div class="ky-kutu" style="margin-top:12px">Bu kontrol 20 günden eski. Yenisi gelmediyse Claude’a “15 günlük kontrolü yap” yaz.</div>' : ''}</div>
    ${G.length ? `<div class="card">${kb('Değişen kurallar')}${G.map((x) => `<div class="fk-g"><small>${x.t ? fkGun(x.t) : 'günü belli değil'}</small><b>${esc(x.ad)}</b><p>${esc(x.m)}</p><p><b>Sana etkisi:</b> ${esc(x.e)}</p>${fkKaynak(x.u)}</div>`).join('')}</div>` : ''}
    ${H.length > 1 ? grup(katla('fkgec', 'Önceki kontroller', `${H.length - 1} kontrol`, H.slice(1).map((x) => `<div class="row"><span class="sub">${fkGun(x[0])}</span><b class="${x[1] ? 'dn' : ''}">${x[1] ? `${x[1]} sorun` : x[2] ? `${x[2]} konu izlendi` : 'sorun yok'}</b></div>`).join(''))) : ''}
    <div class="note ky-alt-not">Sonraki kontrol ${fkGun(fkKontrolGunu())}, sonraki sınav ${fkGun(fkSinavGunu())}.</div>`;
}

/* ---------- ekran ---------- */
SEK_YER.fikir = { fikirler: ['fikirler'], sinanan: ['sinanan'], kontrol: ['kontrol'] };
const fkDamga = () => (FK ? `${FK.t}|${(FK.sinav || {}).t || ''}|${FK.L.length}` : '');
function ekranFikir() {
  const geri = '<a class="iconbtn" href="#bugun" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>';
  if (!FK) return `${head('Fikir defteri', '', geri)}<div class="card"><div class="small sub">Defter yükleniyor. İnternet bağlantın yoksa bağlanınca gelir.</div></div>`;
  if (store.get('fikirGor', '') !== fkDamga()) store.set('fikirGor', fkDamga(), true);
  return head('Fikir defteri', 'Kural daha iyi olabilir mi?', geri) + sekmeli('fikir', 'Fikir defteri bölümleri', [['fikirler', 'Fikirler', true, fkFikirler], ['sinanan', 'Sınananlar', true, fkSinananlar], ['kontrol', 'Kontrol', !!FK.kontrol, fkKontrol]], 'fikirler');
}
EKRAN.fikir = ekranFikir;

/* ---------- öbür ekranlar ---------- */
function fkUst() { // Bugün'ün başında: yalnız son kontrolde sorun çıktıysa
  const K = FK && FK.kontrol, s = K && K.L.filter((x) => x.s === 2); if (!s || !s.length || Math.round((parseIso(bugunIso()) - parseIso(K.t)) / 864e5) > 30) return '';
  return `<div class="banner red">${ICON.warn}<span><b>Sistem kontrolünde sorun çıktı:</b> ${esc(s[0].ad)}. ${esc(s[0].m)} İşlemden önce <a href="#fikir/kontrol" style="font-weight:700">kontrole bak</a>.</span></div>`;
}
function fkBugun() { // Bugün › Takip: yalnız yeni bir şey varsa; ekran açılınca kaybolur
  if (!FK || store.get('fikirGor', '') === fkDamga()) return ''; const g = fkSay(['gecti', 'umut']), yeni = FK.sinav && FK.sinav.t === FK.t;
  return `<a class="kr-git" href="#fikir/${g ? 'fikirler' : yeni ? 'sinanan' : 'kontrol'}"><span class="ct">Fikir defteri</span><small>${g ? `${g} fikir onayını bekliyor` : yeni ? 'yeni sınav sonucu' : 'yeni kontrol'}</small></a>`;
}
const fkGit = () => (FK ? `<a class="kr-git" href="#fikir/fikirler"><span class="ct">Fikir defteri</span><small>${fkSay(['bekliyor', 'veri'])} sırada, ${fkSay(['deneme'])} denemede</small></a>` : '');
const fkSaglik = () => { const K = FK && FK.kontrol; return K ? `<a class="lnk" href="#fikir/kontrol">15 günlük kontrol, ${kisaTarih(K.t)}: ${fkKontrolOz(K)[0].toLocaleLowerCase('tr')}</a>` : ''; };

document.addEventListener('click', (e) => { // haritada en yakın nokta; üst üste duranlarda her dokunuş sıradakine geçer
  const s = e.target.closest && e.target.closest('[data-act="fkNokta"]'); if (!s) return;
  const k = s.getBoundingClientRect(), o = FKM.W / k.width, x = (e.clientX - k.left) * o, y = (e.clientY - k.top) * o, N = fkNoktalar().slice(0, -1), u = N.map((r, i) => [Math.hypot(r.X - x, r.Y - y), i]).sort((a, b) => a[0] - b[0]);
  if (!u.length || u[0][0] > 30) return; const Y = u.filter((q) => q[0] <= Math.max(11, u[0][0] + 3)).map((q) => q[1]), i = Y.indexOf(FK_SEC); FK_SEC = Y[(i + 1) % Y.length];
  s.querySelectorAll('.n').forEach((n) => n.classList.toggle('on', Number(n.dataset.i) === FK_SEC)); const c = s.querySelector(`[data-i="${FK_SEC}"]`); if (c) c.parentNode.insertBefore(c, s.querySelector('circle.m'));
  document.getElementById('fkSec').innerHTML = fkSecYazi(N[FK_SEC]);
});
