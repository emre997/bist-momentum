/* Piyasa nabzı: Liste sekmesindeki bilgi kartı. Borsanın bugünkü halini üç soruyla anlatır; hiçbir kararı etkilemez. Yabancı alımı altta tek satır: ileriyi göstermiyor.
   Veri: data.json → nabiz (motor), ucuzluk için kiyas.json. app.js ve kiyas.js'ten sonra yüklenir. */
'use strict';

/* "Geçmişte yol gösterdi mi?" metinleri 22 Aralık 2026 sınamasından (2011-2026, reel BIST100, bugünkü hisse listesi). */
const NB_GECMIS = {
  gen: '<b>Hayır.</b> Borsa zayıfken hisselerin hızla toparlandığı 19 dönem oldu; sonraki 12 ayda enflasyonu yenme oranı ancak %49 oldu. Durumu anlatır, geleceği söylemez.',
  ucuz: '<b>Biraz.</b> Borsa en pahalı dörtte birdeyken sonraki 12 ayda enflasyonu yenme oranı %23, en ucuz onda birdeyken %70 oldu. Ama yalnız 6 ve 9 ayrı döneme dayanıyor, kural sayılmaz. Ucuz borsa daha da ucuzlayabilir ya da yıllarca ucuz kalabilir.',
  faiz: '<b>Kısa vadede hayır.</b> Farkın daralması ya da açılması, sonraki 6 ayda borsada belirgin bir fark yaratmadı.',
  yab: '<b>Hayır.</b> Yabancı alımı aynı haftalardaki yükselişle birlikte görülüyor, ama sonraki haftaları söylemiyor (2020\'den beri).'
};
/* 2011'den beri günlerin yüzde kaçında bu kadar ya da daha düşüktü? (sınamadaki dağılım, ara değer) */
const NB_DAG = { kisa: [[0, 0], [15, 4.6], [30, 25], [50, 54], [70, 77], [100, 100]], uzun: [[0, 0], [4.7, 0.2], [15, 2.6], [30, 15], [50, 50], [70, 78], [100, 100]] };
function nbSira(t, x) { const d = NB_DAG[t]; for (let i = 1; i < d.length; i++) if (x <= d[i][0]) return d[i - 1][1] + (x - d[i - 1][0]) / (d[i][0] - d[i - 1][0]) * (d[i][1] - d[i - 1][1]); return 100; }
const nbY = (x, d = 0) => (x < 0 ? '−' : '') + '%' + nf(d).format(Math.abs(x));
const nbMn = (x) => `${x >= 0 ? '+' : '−'}${nf(0).format(Math.abs(x))}\u00a0mn\u00a0$`;

function nbUcuz() { // BIST100'ün enflasyondan ve kurdan arındırılmış seviyesi (ay sonları, 2010'dan beri)
  const C = typeof kyBaglam === 'function' ? kyBaglam() : null; if (!C || !C.mevcut.includes('bist') || !C.mevcut.includes('usd')) return null;
  const s = C.K.s, dizi = (b) => { const o = []; for (let i = 0; i <= C.iT; i++) if (s.bist[i] > 0 && s[b][i] > 0) o.push({ i, v: s.bist[i] / s[b][i] }); return o; };
  const oz = (o) => { const son = o[o.length - 1], z = o.reduce((p, q) => (q.v > p.v ? q : p)); return { o, son, sira: o.filter((x) => x.v <= son.v).length / o.length * 100, zirve: C.K.ay[z.i], dus: (son.v / z.v - 1) * 100, once: o.length > 1 ? (son.v / o[o.length - 2].v - 1) * 100 : 0 }; };
  const r = dizi('tufe'), d = dizi('usd'); if (r.length < 60 || d.length < 60) return null;
  return { ay: C.K.ay[C.iT], ay0: C.K.ay[r[0].i], r: oz(r), d: oz(d) };
}
function nbCizgi(seriler, etiket, sol, sag, yuzde) { // sade çizgi grafik; seriler: [{ a, renk, kes }]
  const W = 300, H = 84, hep = seriler.flatMap((s) => s.a).filter((x) => x !== null && isFinite(x)), lo = yuzde ? 0 : Math.min(...hep) * 0.95, hi = yuzde ? 100 : Math.max(...hep) * 1.03;
  const Y = (v) => (H - 3 - (v - lo) / (hi - lo) * (H - 6)).toFixed(1), yol = (a) => a.map((v, i) => v === null || !isFinite(v) ? null : `${(i * (W - 6) / (a.length - 1)).toFixed(1)},${Y(v)}`).filter(Boolean).join(' ');
  return `<svg class="nb-svg" viewBox="0 0 ${W} ${H + 15}" width="100%" role="img" aria-label="${etiket}">${yuzde ? [0, 50, 100].map((v) => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/>`).join('') : `<line x1="0" x2="${W}" y1="${H}" y2="${H}" style="stroke:var(--line)"/>`}
    ${seriler.map((s) => `<polyline points="${yol(s.a)}" fill="none" style="stroke:${s.renk}" stroke-width="2" stroke-linejoin="round"${s.kes ? ' stroke-dasharray="4 3"' : ''}/>`).join('')}
    ${seriler.map((s) => `<circle cx="${W - 6}" cy="${Y(s.a[s.a.length - 1])}" r="3" style="fill:${s.renk}"/>`).join('')}
    <text x="0" y="${H + 13}" class="eks">${sol}</text><text x="${W}" y="${H + 13}" text-anchor="end" class="eks">${sag}</text></svg>`;
}
function nbCubuk(a, etiket, sol, sag) { // haftalık alım (yukarı) ve satım (aşağı)
  const W = 300, H = 84, mx = Math.max(...a.map(Math.abs), 1), g = W / a.length, o = H / 2;
  return `<svg class="nb-svg" viewBox="0 0 ${W} ${H + 15}" width="100%" role="img" aria-label="${etiket}">${a.map((v, i) => { const h = Math.max(1, Math.abs(v) / mx * (o - 2)); return `<rect x="${(i * g + 1).toFixed(1)}" y="${(v >= 0 ? o - h : o).toFixed(1)}" width="${(g - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1" style="fill:var(${v >= 0 ? '--up' : '--dn'})"/>`; }).join('')}
    <line x1="0" x2="${W}" y1="${o}" y2="${o}" style="stroke:var(--mut)"/><text x="0" y="${H + 13}" class="eks">${sol}</text><text x="${W}" y="${H + 13}" text-anchor="end" class="eks">${sag}</text></svg>`;
}
const nbSatir = (id, soru, deger, renk, alt, ic, mini = '') => `<button class="nb" ${kt('nb_' + id, soru, `${ic}<div class="yol-k"><b>Geçmişte yol gösterdi mi?</b> ${NB_GECMIS[id]}</div>`)}><span class="yol-m"><span class="nb-s">${soru}</span><span class="nb-a">${alt}</span></span>${mini}<b class="nb-d ${renk}">${deger}</b></button>`;

function nabizKarti() {
  const N = D && D.nabiz, M = D && D.market; if (!M) return '';
  const U = nbUcuz(), G = N && N.gen, F = N && N.faiz && N.faiz.simdi ? N.faiz : null, B = N && N.yab, h = [];
  // 1) kaç hisse yükselişte
  if (G) {
    const f = G.kisaOnce === null ? null : G.kisa - G.kisaOnce, s = nbSira('kisa', G.kisa), su = G.uzun === null ? null : nbSira('uzun', G.uzun);
    const az = (x) => x < 1 ? '%1\'inden azında' : `yaklaşık ${nbY(x)} kadarında`;
    h.push(nbSatir('gen', 'Kaç hisse yükselişte?', nbY(G.kisa), G.kisa < 30 ? 'am' : G.kisa > 60 ? 'up' : '', f === null ? '' : Math.abs(f) < 3 ? `geçen ayla benzer (${nbY(G.kisaOnce)})` : `geçen ay ${nbY(G.kisaOnce)}, ${f > 0 ? 'arttı' : 'azaldı'}`,
      `${nbCizgi([{ a: G.seriK, renk: 'var(--txt)' }, { a: G.seriU, renk: 'var(--gold)', kes: true }], 'Son bir yılda yükselişteki hisselerin oranı', kisaTarih(G.from) + ' ' + G.from.slice(0, 4), 'bugün', true)}
      <div class="nb-l"><span><i style="background:var(--txt)"></i>kısa vadeli trendi yukarı ${nbY(G.kisa)}</span><span><i style="background:var(--gold)"></i>200 günlük ortalamasının üstünde ${G.uzun === null ? '–' : nbY(G.uzun)}</span></div>
      <div class="yol-k">2011'den beri kısa vadeli oran günlerin ${az(s)}${su === null ? '' : `, uzun vadeli oran ${az(su)}`} bu kadar düşüktü. Oran düşükse düşüş birkaç hisseden değil, genelden geliyor demektir.</div>`, grMini(G.seriK)));
  }
  // 2) ucuz mu
  if (U) {
    const s = U.r.sira, ad = s <= 25 ? 'Ucuz' : s >= 75 ? 'Pahalı' : 'Orta';
    h.push(nbSatir('ucuz', 'Borsa ucuz mu?', ad, s >= 75 ? 'am' : '', `enflasyona göre zirvesinin ${nbY(Math.abs(U.r.dus))} altında`,
      `${nbCizgi([{ a: U.r.o.map((x) => x.v), renk: 'var(--txt)' }], 'BIST100, enflasyondan arındırılmış', kyAy(U.ay0), kyAy(U.ay))}
      <div class="yol-k">BIST100, enflasyondan arındırınca ${kyAy(U.r.zirve)} zirvesinin ${nbY(Math.abs(U.r.dus))}, dolar bazında ${kyAy(U.d.zirve)} zirvesinin ${nbY(Math.abs(U.d.dus))} altında. 2010'dan beri ayların ${nbY(s)} kadarında bu seviyede ya da daha aşağıdaydı. Son ayda reel ${kyP(U.r.once)}. ${kyAy(U.ay)} sonu değerleri; temettü dahil değil. İlk dörtte bir «ucuz», son dörtte bir «pahalı» sayılır.</div>`, grMini(U.r.o.slice(-60).map((x) => x.v))));
  }
  // 3) faiz
  if (F) {
    const r = F.simdi.real, e = F.ay3, f = e ? r - e.real : null, ad = r >= 5 ? 'Güçlü' : r >= 0 ? 'Orta' : 'Zayıf';
    const sat = (t, x) => x ? `<div class="nb-t"><span>${t}</span><span>${nbY(x.rate, 1)}</span><span>${nbY(x.infl12, 1)}</span><b>${x.real >= 0 ? '+' : '−'}${nf(1).format(Math.abs(x.real))}</b></div>` : '';
    h.push(nbSatir('faiz', 'Faiz borsaya rakip mi?', ad, r >= 5 ? 'am' : r < 0 ? 'up' : '', `enflasyonun ${nf(1).format(Math.abs(r))} puan ${r >= 0 ? 'üstünde' : 'altında'}${f === null || Math.abs(f) < 1 ? '' : f > 0 ? ', fark açılıyor' : ', fark daralıyor'}`,
      `<div class="nb-t h"><span></span><span>PPF faizi</span><span>Enflasyon</span><span>Fark</span></div>${sat('Şimdi', F.simdi)}${sat('3 ay önce', F.ay3)}${sat('1 yıl önce', F.yil1)}
      <div class="yol-k">Faiz enflasyonun ne kadar üstündeyse para risksiz yerde o kadar rahat kazanır, borsaya gelmesi zorlaşır. Fark brüt faizle, son açıklanan 12 aylık enflasyona göredir.</div>`, grMini(F.seri && F.seri.length > 5 ? F.seri : null)));
  }
  // 4) yabancı
  let yab = '';
  if (B) {
    const ad = B.d4 > 100 ? 'alıyor' : B.d4 < -100 ? 'satıyor' : 'kararsız';
    yab = `<div class="note nb-y">${dok('nb_yab', `Yabancı ${ad}: son 4 haftada net ${nbMn(B.d4)}`, 'Yabancı ne yapıyor?', `${nbCubuk(B.seri, 'Yabancıların haftalık net hisse alımı', kisaTarih(B.from), kisaTarih(B.t))}
      <div class="yol-k">Yurt dışı yerleşikler ${kisaTarih(B.t)} haftasında net <b>${nbMn(B.son)}</b>, son 4 haftada <b>${nbMn(B.d4)}</b>, önceki 4 haftada <b>${nbMn(B.d4Once)}</b>.${B.stok ? ` Ellerindeki hisse yaklaşık ${nf(1).format(B.stok / 1000)} milyar dolar.` : ''} Merkez Bankası haftada bir, yaklaşık bir hafta gecikmeli yayımlar.</div><div class="yol-k"><b>Geçmişte yol gösterdi mi?</b> ${NB_GECMIS.yab}</div>`)}</div>`;
  }
  if (h.length < 2) return '';
  const g = M.ok, us = U ? U.r.sira : null;
  const bir = us === null ? `Borsa ${g ? 'güçlü' : 'zayıf'}.` : us <= 25 ? `Borsa ${g ? 'güçlü ve hâlâ ucuz' : 'zayıf ama ucuz'}.` : us >= 75 ? `Borsa ${g ? 'güçlü ama pahalı' : 'zayıf ve pahalı'}.` : `Borsa ${g ? 'güçlü' : 'zayıf'}; ne ucuz ne pahalı.`;
  const iki = !G ? '' : G.kisa < 30 ? (g ? 'Yükseliş az sayıda hisseye dayanıyor.' : 'Düşüş genele yayılmış.') : G.kisa > 60 ? (g ? 'Yükseliş genele yayılmış.' : 'Hisselerin çoğu toparlanıyor.') : 'Hisseler karışık.';
  const bek = g ? `Borsa güçlü olduğu için hisse alımı zaten açık; karar günü ${D.nextMonthEnd ? kisaTarih(D.nextMonthEnd) : 'ay sonu'}.` : `BIST100'ün ${num(M.sma200)} üstünde kapanması (şimdi ${num(M.xu100)}, ${nbY((M.sma200 / M.xu100 - 1) * 100, 1)} yükselmeli).`;
  return `<div class="card" id="nabiz">${kb('Piyasa nabzı', { i: bi('nabiznot', 'Piyasa nabzı', '<p>Borsanın bugünkü halini üç soruyla anlatır. Bir satıra dokununca grafiği, açıklaması ve geçmişte işe yarayıp yaramadığı açılır.</p><p>Yalnız bilgidir, alım satım kararını değiştirmez.</p>') })}<p class="nb-b">${bir} ${iki}</p>${h.join('')}
    <div class="nb-k"><b>Sistem neyi bekliyor?</b> ${bek}</div>${yab}</div>`;
}
