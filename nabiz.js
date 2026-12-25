/* Nabız kartları: borsa (Piyasa), altın (Altın) ve konut (Kıyas > Evim). Hiçbiri kararı etkilemez.
   Üçer kart: ne oluyor; «Önümüzdeki dönem», yalnız geçmişte sınanıp tutan öngörüler (motor: ongoru.py); göstergeler, bugünkü hal ve geçmişte yol gösterip göstermediği.
   Veri: data.json → nabiz (motor), ucuzluk için kiyas.json. app.js ve kiyas.js'ten sonra yüklenir. */
'use strict';

/* "Geçmişte yol gösterdi mi?" metinleri 22 Aralık 2026 sınamasından (2011-2026, reel BIST100, bugünkü hisse listesi). */
const NB_GECMIS = {
  gen: '<b>Hayır.</b> Borsa zayıfken hisselerin hızla toparlandığı 19 dönem oldu; sonraki 12 ayda enflasyonu yenme oranı ancak %49 oldu. Durumu anlatır, geleceği söylemez.',
  ucuz: '<b>Biraz.</b> Borsa en pahalı dörtte birdeyken sonraki 12 ayda enflasyonu yenme oranı %23, en ucuz onda birdeyken %70 oldu. Ama yalnız 6 ve 9 ayrı döneme dayanıyor, kural sayılmaz. Ucuz borsa daha da ucuzlayabilir ya da yıllarca ucuz kalabilir.',
  faiz: '<b>Kısa vadede hayır.</b> Farkın daralması ya da açılması, sonraki 6 ayda borsada belirgin bir fark yaratmadı.',
  yab: '<b>Hayır.</b> Yabancı alımı aynı haftalardaki yükselişle birlikte görülüyor, ama sonraki haftaları söylemiyor (2020\'den beri).'
};
/* 2 = önceden konan ölçütü geçti, 1 = kısmen, yok = geçmedi (EK 28, 23 Aralık 2026; ölçüt: 10 puan fark, 3/6/12 ayda ve iki yarıda aynı yön, en az 5 ayrı dönem) */
const NB_KANIT = { ucuz: 1, yon: 1, oyn: 1, aPpf: 2, aReel: 1, kHiz: 2, kFaiz: 2 };
Object.assign(NB_GECMIS, {
  yon: '<b>Biraz.</b> 2000\'den beri faiz 6 ayda en az 1 puan düştüğünde BIST100 sonraki 12 ayda PPF\'yi %68, yükseldiğinde %51 oranında geçti (normal %53). Enflasyona göre de aynı: %71 ve %43. Ama dönemin ilk yarısında tersi görülmüştü; fark son yıllardan geliyor.',
  oyn: '<b>Biraz, ama beklediğimin tersi.</b> Dalgalanma ortanın üstündeyken BIST100 sonraki 12 ayda PPF\'yi %70, altındayken %44 oranında geçti. Sert dönemler çoğu zaman iyi başlangıç olmuş. Sistem yine de borsanın ortalamasını geçmesini bekler.',
  aPpf: '<b>Evet.</b> 2001\'den beri altın 12 ayda PPF\'nin önündeyken sonraki 12 ayda da %82 oranında önde kaldı; gerideyken %46. Yalnız 2010 sonrasına bakınca %88 ve %55. Bugünkü gibi PPF enflasyonun üstünde kazandırırken fark daha da belirgin: %75 ve %42. Sistemin altın kuralı da buna dayanıyor.',
  aReel: '<b>Biraz.</b> PPF bir yıl boyunca enflasyonun altında kaldıysa altın sonraki 12 ayda onu %79, üstünde kazandırdıysa %61 oranında geçti. Ama dönemin ilk yarısında tersi görülmüştü.',
  aUs: '<b>Hayır, hatta tersi.</b> Faiz yükselirken altın o günlerde düşer. Ama 6 ayda yükselmiş olması sonrasını söylemedi: sonraki 12 ayda altın PPF\'yi %81, faiz düşerken %70 oranında geçti (2003\'ten beri).',
  aUsd: '<b>Hayır, hatta tersi.</b> Dolar güçlenirken altın o günlerde zorlanır. 6 ayda güçlenmiş doların ardından altın sonraki 12 ayda PPF\'yi %76, zayıflamış doların ardından %65 oranında geçti.',
  aPah: '<b>Ölçmeye yetmiyor.</b> Ons bu kadar pahalıyken sonraki 12 ayda PPF\'yi %69 oranında geçti, normali %81. Ama yalnız 4 ayrı dönem var; hüküm verilmez.',
  kHiz: '<b>Evet, en güçlü gösterge bu.</b> Konut fiyatı yavaş döner. İstanbul\'da fiyat 3 ay enflasyonu geçtiyse sonraki 6 ayda da %86 oranında geçti; geride kaldıysa %23. Türkiye genelinde %81 ve %27. İki yarıda da aynı. Ocak zamlarının etkisi ayıklanınca İstanbul\'da isabet %77\'den %82\'ye çıktı.',
  kFaiz: '<b>Evet, ama daha zayıf.</b> Kredi faizi 6 ayda en az 1 puan düştüyse İstanbul\'da fiyat sonraki 6 ayda enflasyonu %62, yükseldiyse %51 oranında geçti (Türkiye %67 ve %51). Asıl farkı, fiyat zaten yavaşlamışken yaratıyor.',
  kSatis: '<b>Hayır.</b> Satışın geçen yıldan çok ya da az olması sonraki fiyatı ayırmadı (6 ayda %53\'e %54). İpotekli satışın payı da ayırmadı.',
  kKira: '<b>Hayır.</b> Kiranın fiyattan hızlı artması sonrasında fiyatı yükseltmedi, tersi görüldü. Ama 2019\'dan beri yalnız 2-3 dönem var.',
  kPah: '<b>Ölçmeye yetmiyor.</b> Fiyat 5 yıllık ortalamasının altındayken sonraki 12 ay daha iyi geçti (%75\'e %51), ama bu yalnız 2 dönem.'
});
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
const nbTag = (id) => NB_KANIT[id] === 2 ? '<em class="nb-g iyi">yol gösterdi</em>' : NB_KANIT[id] === 1 ? '<em class="nb-g">biraz yol gösterdi</em>' : '';
const nbSatir = (id, soru, deger, renk, alt, ic, mini = '', gec = NB_GECMIS[id]) => `<button class="nb nb-2" ${kt('nb_' + id, soru, `${ic}<div class="yol-k"><b>Geçmişte yol gösterdi mi?</b> ${gec}</div>`)}><span class="nb-r"><span class="nb-s">${soru}</span><b class="nb-d ${renk}">${deger}</b></span><span class="nb-r"><span class="nb-a">${alt}</span>${mini}${nbTag(id)}</span></button>`;

/* Renk kuralı: yalnız geçmişte yol gösteren göstergelerde renk var; yeşil lehine, kırmızı aleyhine. Kanıtı olmayanlar beyaz. */
/* ---------- önümüzdeki dönem: aralık ve ihtimal (üç kartta aynı düzen) ---------- */
const nbYuv = (x) => num(Math.round(x / 10) * 10), nbIsaretli = (x, d = 0) => `${x >= 0 ? '+' : '−'}\u2060%${nf(d).format(Math.abs(x))}`;
function nbAralikIc(simdi, satirlar, ic, gv) { // fiyat aralığının kutusu: satirlar [['1 ay sonra', [alt, üst]]]; gv: güven anahtarları. Aralıkların tek yeri Piyasa › Öngörü
  return `${satirlar.map(([ad, [a, u]]) => bks(ad, `${nbYuv(a)} – ${nbYuv(u)}`, '', `${nbIsaretli((a / simdi - 1) * 100)} ile ${nbIsaretli((u / simdi - 1) * 100)} arası`)).join('')}${ic}${gvBlok(gv, satirlar.map((x) => x[0])).ic}`;
}
const nbAralikGit = (soru, alt) => `<button class="nb-on nb-gt" data-act="nbGit" data-h="liste" data-s="ongoru"><span class="nb-s">${soru}</span><span class="nb-a">${alt}</span></button>`; // nabız kartlarında rakam yinelenmez, yerine götürür
/* İşaretlerin dili, bütün grafiklerde aynı: beyaz çizgi şimdi, gri çizgi normali, kesikli çizgi enflasyon. Kırmızı yalnız senden iş beklenince ve alarmda. */
const isrt = (tur, yazi) => `<div class="nb-a isrt"><u class="nb-im${tur === 'simdi' ? '' : ' ' + tur}"></u>${{ simdi: 'beyaz', no: 'gri', en: 'kesikli' }[tur]} çizgi: ${yazi}</div>`;
/* İhtimalin tek biçimi: on nokta. Dolu olan ihtimal, soluk olan belirsizlik payı, gri çizgi normali. İhtimal olmayan rakamda kullanılmaz. */
const ihNk = (a, u = a, n = 0, c = '') => `<span class="on10${c ? ' ' + c : ''}" aria-hidden="true"><span><i style="width:${Math.max(a, 1.5)}%"></i>${u - a >= 4 ? `<i class="ek" style="left:${a}%;width:${u - a}%"></i>` : ''}</span>${n ? `<u style="left:${n}%"></u>` : ''}</span>`;
const nbPay = (a, u = a) => u < 1 ? "%1'den az" : u - a < 4 ? '%' + Math.round((a + u) / 2) : `%${a}–${u}`;
function nbIhtimal(id, soru, sut, alt, ic, gv) { // sut: [['3 ay içinde', en az, en çok, normal]]; gv: güven anahtarları
  const G = gvBlok(gv, sut.map((x) => x[0]));
  return `<button class="nb-on" ${kt('nb_' + id, soru, ic + G.ic)}>${gvBas(soru, G.im)}<span class="nb-ih" style="grid-template-columns:repeat(${sut.length},minmax(0,1fr))">${sut.map(([ad, a, u, n], i) => `<span><b>${nbPay(a, u)}</b><small>${ad}</small>${ihNk(a, u, n)}${G.kol[i] || ''}</span>`).join('')}</span><span class="nb-a">${alt}</span></button>`;
}
const nbSoz = (p) => p < 10 ? 'beklenmiyor' : p < 40 ? 'zor' : p < 60 ? 'yarı yarıya' : p < 90 ? 'olası' : 'çok olası';
const nbSozler = (p, ad) => { // aynı sözler birleşir: «6 aya kadar beklenmiyor, 12 ayda zor»
  const o = []; p.forEach((x, i) => { const s = nbSoz(x), l = o[o.length - 1]; if (l && l.s === s) { l.i = i; l.c = 1; } else o.push({ s, i }); });
  return o.map((x) => x.c ? (x.i === p.length - 1 && o.length === 1 ? `${ad[x.i]} içinde ${x.s}` : `${ad[x.i]}a kadar ${x.s}`) : `${ad[x.i]}da ${x.s}`).join(', ');
};
const nbOn = () => (D && D.nabiz && D.nabiz.on) || {};
/* Uzun nabız kartı üçe ayrılır: ne oluyor, önümüzdeki dönem, göstergeler. Her kart tek soruya cevap verir. */
const nbKart = (ad, id = '') => `</div><div class="card"${id ? ` id="${id}"` : ''}>${kb(ad, ad === 'Göstergeler' ? { sag: '<span class="nb-lj"><i class="y"></i>lehine<i class="k"></i>aleyhine</span>' } : {})}`;

function nabizKarti() {
  const N = D && D.nabiz, M = D && D.market; if (!M) return '';
  const U = nbUcuz(), G = N && N.gen, F = N && N.faiz && N.faiz.simdi ? N.faiz : null, B = N && N.yab, h = [];
  const O = nbOn().borsa, son = [];
  // kanıtı olan yeni göstergeler: faizin yönü ve dalgalanma
  if (O && O.faiz && O.faiz.once !== null) {
    const f = O.faiz.v - O.faiz.once, ad = f <= -1 ? 'Düşüyor' : f >= 1 ? 'Yükseliyor' : 'Yatay';
    son.push(nbSatir('yon', 'Faiz hangi yönde?', ad, f >= 1 ? 'dn' : f <= -1 ? 'up' : '', `PPF vergi sonrası %${nf(0).format(O.faiz.v)}, 6 ay önce %${nf(0).format(O.faiz.once)}`,
      `${nbCizgi([{ a: O.faiz.seri, renk: 'var(--txt)' }], "PPF'nin yıllık net faizi, son 2 yıl", '2 yıl önce', kyAy(O.faiz.ay))}<div class="yol-k">PPF'nin aylık net getirisinin yıllık karşılığı; ${kyAy(O.faiz.ay)} sonunda biten 2 ayın ortalaması. Faiz düşerken para borsaya dönmeye başlar, yükselirken PPF ve mevduatta kalır.</div>`, grMini(O.faiz.seri)));
  }
  if (O && O.oyn) {
    const y = O.oyn, sert = y.yz >= 50;
    son.push(nbSatir('oyn', 'Dalgalanma ne kadar sert?', sert ? 'Sert' : 'Sakin', '', `ayların %${y.yz} kadarından sert`,
      `${nbCizgi([{ a: y.seri, renk: 'var(--txt)' }], 'BIST100 dalgalanması, son 1 yıl', '1 yıl önce', 'bugün')}<div class="yol-k">BIST100'ün son 60 iş günündeki günlük hareketlerinin yıllık karşılığı: <b>%${y.v}</b>. 2000'den beri ayların yaklaşık %${y.yz} kadarında bundan sakindi.</div>`, grMini(y.seri)));
  }
  // 1) kaç hisse yükselişte
  if (G) {
    const f = G.kisaOnce === null ? null : G.kisa - G.kisaOnce, s = nbSira('kisa', G.kisa), su = G.uzun === null ? null : nbSira('uzun', G.uzun);
    const az = (x) => x < 1 ? '%1\'inden azında' : `yaklaşık ${nbY(x)} kadarında`;
    h.push(nbSatir('gen', 'Kaç hisse yükselişte?', nbY(G.kisa), '', f === null ? '' : Math.abs(f) < 3 ? `geçen ayla benzer (${nbY(G.kisaOnce)})` : `geçen ay ${nbY(G.kisaOnce)}, ${f > 0 ? 'arttı' : 'azaldı'}`,
      `${nbCizgi([{ a: G.seriK, renk: 'var(--txt)' }, { a: G.seriU, renk: 'var(--gold)', kes: true }], 'Son bir yılda yükselişteki hisselerin oranı', kisaTarih(G.from) + ' ' + G.from.slice(0, 4), 'bugün', true)}
      <div class="nb-l"><span><i style="background:var(--txt)"></i>kısa vadeli trendi yukarı ${nbY(G.kisa)}</span><span><i style="background:var(--gold)"></i>200 günlük ortalamasının üstünde ${G.uzun === null ? '–' : nbY(G.uzun)}</span></div>
      <div class="yol-k">2011'den beri kısa vadeli oran günlerin ${az(s)}${su === null ? '' : `, uzun vadeli oran ${az(su)}`} bu kadar düşüktü. Oran düşükse düşüş birkaç hisseden değil, genelden geliyor demektir.</div>`, grMini(G.seriK)));
  }
  // 2) ucuz mu
  if (U) {
    const s = U.r.sira, ad = s <= 25 ? 'Ucuz' : s >= 75 ? 'Pahalı' : 'Orta';
    h.push(nbSatir('ucuz', 'Borsa ucuz mu?', ad, s >= 75 ? 'dn' : s <= 25 ? 'up' : '', `enflasyona göre zirvesinin ${nbY(Math.abs(U.r.dus))} altında`,
      `${nbCizgi([{ a: U.r.o.map((x) => x.v), renk: 'var(--txt)' }], 'BIST100, enflasyondan arındırılmış', kyAy(U.ay0), kyAy(U.ay))}
      <div class="yol-k">BIST100, enflasyondan arındırınca ${kyAy(U.r.zirve)} zirvesinin ${nbY(Math.abs(U.r.dus))}, dolar bazında ${kyAy(U.d.zirve)} zirvesinin ${nbY(Math.abs(U.d.dus))} altında. 2010'dan beri ayların ${nbY(s)} kadarında bu seviyede ya da daha aşağıdaydı. Son ayda reel ${kyP(U.r.once)}. ${kyAy(U.ay)} sonu değerleri; temettü dahil değil. İlk dörtte bir «ucuz», son dörtte bir «pahalı» sayılır.</div>`, grMini(U.r.o.slice(-60).map((x) => x.v))));
  }
  // 3) faiz
  if (F) {
    const r = F.simdi.real, e = F.ay3, f = e ? r - e.real : null, ad = r >= 5 ? 'Güçlü' : r >= 0 ? 'Orta' : 'Zayıf';
    const sat = (t, x) => x ? `<div class="nb-t"><span>${t}</span><span>${nbY(x.rate, 1)}</span><span>${nbY(x.infl12, 1)}</span><b>${x.real >= 0 ? '+' : '−'}${nf(1).format(Math.abs(x.real))}</b></div>` : '';
    h.push(nbSatir('faiz', 'Faiz borsaya rakip mi?', ad, '', `enflasyonun ${nf(1).format(Math.abs(r))} puan ${r >= 0 ? 'üstünde' : 'altında'}${f === null || Math.abs(f) < 1 ? '' : f > 0 ? ', fark açılıyor' : ', fark daralıyor'}`,
      `<div class="nb-t h"><span></span><span>PPF faizi</span><span>Enflasyon</span><span>Fark</span></div>${sat('Şimdi', F.simdi)}${sat('3 ay önce', F.ay3)}${sat('1 yıl önce', F.yil1)}
      <div class="yol-k">Faiz enflasyonun ne kadar üstündeyse para PPF ve mevduatta o kadar rahat kazanır, borsaya gelmesi zorlaşır. Fark brüt faizle, son açıklanan 12 aylık enflasyona göredir.</div>`, grMini(F.seri && F.seri.length > 5 ? F.seri : null)));
  }
  // 4) yabancı
  let yab = '';
  if (B) {
    const ad = B.d4 > 100 ? 'alıyor' : B.d4 < -100 ? 'satıyor' : 'kararsız';
    yab = `<div class="note nb-y">${dok('nb_yab', `Yabancı ${ad}: son 4 haftada net ${nbMn(B.d4)}`, 'Yabancı ne yapıyor?', `${nbCubuk(B.seri, 'Yabancıların haftalık net hisse alımı', kisaTarih(B.from), kisaTarih(B.t))}
      <div class="yol-k">Yurt dışı yerleşikler ${kisaTarih(B.t)} haftasında net <b>${nbMn(B.son)}</b>, son 4 haftada <b>${nbMn(B.d4)}</b>, önceki 4 haftada <b>${nbMn(B.d4Once)}</b>.${B.stok ? ` Ellerindeki hisse yaklaşık ${nf(1).format(B.stok / 1000)} milyar dolar.` : ''} Merkez Bankası haftada bir, yaklaşık bir hafta gecikmeli yayımlar.</div><div class="yol-k"><b>Geçmişte yol gösterdi mi?</b> ${NB_GECMIS.yab}</div>`)}</div>`;
  }
  if (h.length < 2) return '';
  if (U && G) h.unshift(h.splice(1, 1)[0]); // kanıtı olanlar üstte: ucuzluk, faizin yönü, dalgalanma
  h.splice(U ? 1 : 0, 0, ...son);
  const g = M.ok, us = U ? U.r.sira : null;
  const bir = us === null ? `Borsa ${g ? 'güçlü' : 'zayıf'}.` : us <= 25 ? `Borsa ${g ? 'güçlü ve hâlâ ucuz' : 'zayıf ama ucuz'}.` : us >= 75 ? `Borsa ${g ? 'güçlü ama pahalı' : 'zayıf ve pahalı'}.` : `Borsa ${g ? 'güçlü' : 'zayıf'}; ne ucuz ne pahalı.`;
  const iki = !G ? '' : G.kisa < 30 ? (g ? 'Yükseliş az sayıda hisseye dayanıyor.' : 'Düşüş genele yayılmış.') : G.kisa > 60 ? (g ? 'Yükseliş genele yayılmış.' : 'Hisselerin çoğu toparlanıyor.') : 'Hisseler karışık.';
  const bek = g ? `Borsa güçlü olduğu için hisse alımı zaten açık; karar günü ${D.nextMonthEnd ? kisaTarih(D.nextMonthEnd) : 'ay sonu'}.` : `BIST100'ün ${num(M.sma200)} üstünde kapanması (şimdi ${num(M.xu100)}, ${nbY((M.sma200 / M.xu100 - 1) * 100, 1)} yükselmeli).`;
  return `<div class="card" id="nabiz">${kb('Piyasa nabzı', { i: bi('nabiznot', 'Piyasa nabzı', NB_NOT('Borsanın')) })}${ucSatir(`${bir} ${iki}`, anBorsaNeden(), anBorsa())}${O ? `${nbBorsaDegisti(O)}${nbKart('Önümüzdeki dönem')}${nbBorsaOn(O)}<div class="nb-k"><b>Sistem neyi bekliyor?</b> ${bek}</div>${nbSenBorsa(O)}${nbKarneBorsa()}${nbKart('Göstergeler')}` : ''}${h.join('')}
    ${O ? '' : `<div class="nb-k"><b>Sistem neyi bekliyor?</b> ${bek}</div>`}${yab}</div>`;
}

const NB_NOT = (kim) => `<p><b>Önümüzdeki dönem:</b> geçmişte sınanmış öngörüler. Kesin sonuç değil, ihtimal ve aralık verir.</p><p><b>Göstergeler:</b> ${kim} bugünkü halini sorularla anlatır. Bir satıra dokununca grafiği, açıklaması ve geçmişte işe yarayıp yaramadığı açılır. «Yol gösterdi» yazanlar, sonuçlara bakmadan konan ölçütü geçenlerdir.</p><p><b>Renkler:</b> yalnız geçmişte yol gösteren göstergeler renklidir. Yeşil lehine, kırmızı aleyhine demek; beyaz olanlar yalnız durumu anlatır.</p><p>Bütün göstergeleri tek puanda toplamayı da denedim. Yönü normal orandan daha iyi bilemedi, bu yüzden toplam puan yok.</p><p>Yalnız bilgidir, alım satım kararını değiştirmez. Yatırım tavsiyesi değildir.</p>`;
const NB_TUTTU = (a, x) => `<div class="yol-k">Bugünkü dalgalanma, geçmişte görülen hareketlerle çarpılır. ${x} Kalanların yarısı altında, yarısı üstünde bitti. Yön söylemez: ${a} nereye gideceğini değil, ne kadar oynayabileceğini gösterir.</div>`;
const nbBorsaArIc = (O) => nbAralikIc(O.p, [['1 ay sonra', O.ar[0]], ['3 ay sonra', O.ar[1]]], NB_TUTTU("BIST100'ün", "2005'ten beri her hafta denendi: 10 aralığın 8'i tuttu (1 ayda %80, 3 ayda %79)."), ['b1', 'b3']);
const nbAltinArIc = (O) => nbAralikIc(O.p, [['1 ay sonra', O.ar]], NB_TUTTU('gram altının', "2009'dan beri her hafta denendi: 10 aralığın 8'i tuttu.") + '<div class="yol-k">3 aylık aralık son yıllarda yeterince tutmadı (%68), bu yüzden göstermiyorum.</div>', ['a1']);

function nbBorsaOn(O) {
  if (!O || !O.ar || !O.ih) return '';
  const I = O.ih, c = ['1 ay', '3 ay', '6 ay'], p = I.sim.map((x, i) => I.sik ? [Math.min(x, I.sik[i]), Math.max(x, I.sik[i])] : [x, x]), ort = (i) => (p[i][0] + p[i][1]) / 2;
  const ar = nbAralikGit('BIST100 nerede olur?', "1 ve 3 ay sonrası, altınla yan yana: Öngörü'de");
  const ih = I.alt ? nbIhtimal('oIh', 'Hisse alımı açılır mı?', p.map((x, i) => [`${c[i]} içinde`, x[0], x[1]]), nbSozler([0, 1, 2].map(ort), c),
    `<p>BIST100'ün 200 günlük ortalamasının (bugün ${num(I.sma)}) üstünde en az bir gün kapatma ihtimali. Sistem o zaman hisse almaya başlar.</p>${p.map((x, i) => bks(`${c[i]} içinde`, nbPay(x[0], x[1]))).join('')}
    <div class="yol-k">${I.sik ? `İki hesabın arası: bugünkü dalgalanmayla kurulan 4.000 olası yol ve endeksin ortalamaya bu kadar uzak olduğu geçmiş günler (${I.ayri} ayrı dönem).` : 'Bugünkü dalgalanmayla kurulan 4.000 olası yoldan hesaplanır.'}</div>
    ${I.duz ? `<div class="yol-k"><b>Ortalama da iniyor.</b> BIST100 bugünkü yerinde saysa bile şart yaklaşık ${I.duz} iş günü (${nf(0).format(I.duz / 21)} ay) sonra kendiliğinden açılır.</div>` : ''}
    <div class="yol-k"><b>Tuttu mu?</b> 2005'ten beri her hafta denendi. 3 ay için %20–40 denen haftaların %30'unda, %40–60 denenlerin %42'sinde, %60–80 denenlerin %66'sında açıldı. Hesap biraz iyimser.</div><div class="yol-k"><b>Açılması yetmez.</b> 2010'dan beri 13 dönüşün 8'inde endeks 20 iş günü içinde yeniden ortalamanın altına indi.</div>`, ['i21', 'i63', 'i126'])
    : nbIhtimal('oIh', 'Borsa ortalamasının altına iner mi?', p.slice(0, 2).map((x, i) => [`${c[i]} içinde`, x[0], x[1]]), nbSozler([0, 1].map(ort), c),
      `<p>BIST100'ün 200 günlük ortalamasının (bugün ${num(I.sma)}) altında en az bir gün kapatma ihtimali. Ay sonunda da altındaysa sistem hisseleri satar.</p>${p.slice(0, 2).map((x, i) => bks(`${c[i]} içinde`, nbPay(x[0], x[1]))).join('')}<div class="yol-k"><b>Tuttu mu?</b> 2005'ten beri her hafta denendi. 3 ay için %20–40 denen haftaların %36'sında, %40–60 denenlerin %48'inde, %60–80 denenlerin %68'inde indi. 6 aylık hesap yeterince tutmadı, bu yüzden yok.</div>`, ['i21', 'i63']);
  return ih + ar;
}

/* ---------- altın nabzı (Altın ekranı) ---------- */
/* Oranlar üç ayrı sayımla: bütün yıllar, PPF enflasyonun üstünde kazandırırken (arti), altında kalırken (eksi). Hangisinin gösterileceğini duzen.js'teki «Bugünkü düzen / Bütün yıllar» seçimi belirler.
   PPF'nin geçmişi gerçek fon getirileriyle düzeltildikten sonra hepsi yeniden sayıldı (EK 47). n: [ay, ayrı dönem]; ongoru.py'deki ORAN ile aynı kalmalı. */
const NB_ALTIN = { // sonraki 3/6/12 ayda PPF'yi geçme oranı, 2001'den beri ay sonları
  hepsi: { onde: { p: [62, 73, 82], n: [216, 7] }, geride: { p: [49, 48, 46], n: [85, 7] }, normal: [58, 66, 71] },
  arti: { onde: { p: [58, 63, 75], n: [86, 10] }, geride: { p: [49, 44, 42], n: [55, 6] }, normal: [55, 55, 61] },
  eksi: { onde: { p: [64, 80, 85], n: [130, 8] }, geride: { p: [50, 57, 53], n: [30, 4] }, normal: [61, 76, 79] }
};
function nbTab(T, hal) { // { v, N, mod, yakin, yok }: seçilen düzenin oranı; benzeri azsa en yakın durum, o da yoksa bütün yıllar
  const m = typeof dzMod === 'function' ? dzMod() : 'hepsi', S = T[m] || T.hepsi, v = S[hal], ok = (x) => x && (m === 'hepsi' || dzYeter(x.n));
  return ok(v) ? { v, N: S.normal, mod: m } : ok(S.geri) ? { v: S.geri, N: S.normal, mod: m, yakin: true } : { v: T.hepsi[hal], N: T.hepsi.normal, mod: 'hepsi', yok: m !== 'hepsi' };
}
const nbSecim = () => (typeof dzSecim === 'function' ? dzSecim() : ''), nbSozD = (m) => (typeof DZ_SOZ === 'object' ? DZ_SOZ[m] : 'bütün yıllarda');
function altinNabzi() {
  const O = nbOn().altin, G = D && D.gold, t = G && G.today; if (!O || !t || t.ppf12 === null || t.ppf12 === undefined) return '';
  const onde = t.ret12m > t.ppf12, fk = t.ret12m - t.ppf12, T = G.trigger, R = t.real, h = [], us = O.us, dx = O.dxy, uf = us ? us.v - us.once : null, df = dx ? (dx.v / dx.once - 1) * 100 : null, c = G.chart || {};
  h.push(nbSatir('aPpf', "Altın PPF'nin önünde mi?", onde ? 'Önde' : 'Geride', onde ? 'up' : 'dn', `12 ayda altın ${nbIsaretli(t.ret12m)}, PPF ${nbIsaretli(t.ppf12)}`,
    `${c.gram ? nbCizgi([{ a: c.sma, renk: 'var(--gold)', kes: true }, { a: c.gram, renk: 'var(--txt)' }], 'Gram altın ve 200 günlük ortalaması, son 1 yıl', '1 yıl önce', 'bugün') : ''}<div class="nb-l"><span><i style="background:var(--txt)"></i>gram altın</span><span><i style="background:var(--gold)"></i>200 günlük ortalaması</span></div><div class="yol-k">Gram altın 12 ayda ${nbIsaretli(t.ret12m, 1)}, PPF net ${nbIsaretli(t.ppf12, 1)}: altın ${nf(0).format(Math.abs(fk))} puan ${onde ? 'önde' : 'geride'}.${typeof t.net12 === 'number' && (t.net12 > t.ppf12) !== onde ? ` Altın fonunun gideri ve vergisi düşülünce ${nbIsaretli(t.net12, 1)} kalıyor ve sıra değişiyor; Karar bölümü bu net rakamı kullanır.` : ''}</div>`, grMini(c.gram)));
  if (R) h.push(nbSatir('aReel', 'Faiz enflasyonu geçiyor mu?', R.real >= 0 ? 'Geçiyor' : 'Geçmiyor', R.real >= 0 ? 'dn' : 'up', `PPF faizi %${nf(0).format(R.rate)}, enflasyon %${nf(0).format(R.infl12)}`,
    `${bks('PPF faizi', `%${virgul(R.rate, 1)}`, '', 'bugünkü, vergi öncesi')}${bks('Enflasyon, 12 ay', `%${virgul(R.infl12, 1)}`)}${bks('Fark', `${R.real >= 0 ? '+' : '−'}${virgul(Math.abs(R.real), 1)} puan`, R.real >= 0 ? 'up' : 'dn')}<div class="yol-k">Faiz enflasyonun üstündeyken parayı TL'de tutmak kazandırır, altının rakibi güçlüdür. Altına inerse sistem boştaki parayı altına geçirir.</div>`, grMini(D.nabiz.faiz && D.nabiz.faiz.seri && D.nabiz.faiz.seri.length > 5 ? D.nabiz.faiz.seri : null)));
  if (us) h.push(nbSatir('aUs', 'ABD faizi hangi yönde?', uf >= .25 ? 'Yükseliyor' : uf <= -.25 ? 'Düşüyor' : 'Yatay', '', `reel %${virgul(us.v, 2)}, 6 ay önce %${virgul(us.once, 2)}`,
    `${nbCizgi([{ a: us.seri, renk: 'var(--txt)' }], "ABD'nin 10 yıllık reel faizi, son 1 yıl", '1 yıl önce', 'bugün')}<div class="yol-k">ABD'nin enflasyona karşı korumalı 10 yıllık tahvilinin faizi. Altın faiz ödemez; bu oran yükseldikçe altın tutmanın bedeli artar.</div>`, grMini(us.seri)));
  if (dx) h.push(nbSatir('aUsd', 'Dolar güçleniyor mu?', df >= 1 ? 'Güçleniyor' : df <= -1 ? 'Zayıflıyor' : 'Yatay', '', `dolar endeksi 6 ayda ${nbIsaretli(df, 1)}`,
    `${nbCizgi([{ a: dx.seri, renk: 'var(--txt)' }], 'Dolar endeksi, son 1 yıl', '1 yıl önce', 'bugün')}<div class="yol-k">Doların 6 büyük para birimine karşı değeri: ${virgul(dx.v, 1)}. Dolar/TL değildir. Güçlü dolar onsu aşağı çeker; gram altında bunun bir kısmını dolar/TL karşılar.</div>`, grMini(dx.seri)));
  if (O.ons) h.push(nbSatir('aPah', 'Altın pahalı mı?', O.ons.yz >= 90 ? 'Pahalı' : O.ons.yz <= 50 ? 'Ucuz' : 'Orta', '', `zirvesinin %${Math.abs(O.ons.dus)} altında, geçmişine göre ${O.ons.yz >= 90 ? 'yine yüksek' : O.ons.yz <= 50 ? 'düşük' : 'ortalarda'}`,
    `${nbCizgi([{ a: O.ons.seri, renk: 'var(--gold)' }], 'Ons altın, ABD enflasyonundan arındırılmış', kyAy(O.ons.bas), 'bugün')}<div class="yol-k">Ons altın ${num(O.ons.p)} dolar. ABD enflasyonundan arındırınca 2000'den beri ayların %${O.ons.yz} kadarında bundan ucuzdu; zirvesinin %${Math.abs(O.ons.dus)} altında.</div>`, grMini(O.ons.seri.slice(-40))));
  const ruzgar = uf === null || df === null ? '' : uf >= .25 && df >= 1 ? 'ABD faizi ve dolar yükseliyor, altını zorluyor.' : uf <= -.25 && df <= -1 ? 'ABD faizi ve dolar geriliyor, altını rahatlatıyor.' : 'ABD faizi ve dolar karışık.';
  const TB = nbTab(NB_ALTIN, onde ? 'onde' : 'geride'), d = TB.v.p, N = TB.N, HP = NB_ALTIN.hepsi, hd = HP[onde ? 'onde' : 'geride'], c3 = ['3 ay', '6 ay', '12 ay'], hepsi = TB.mod === 'hepsi';
  const gec = nbIhtimal('aGec', "Altın PPF'yi geçer mi?", c3.map((x, i) => [`${x}da`, d[i], d[i], N[i]]), `<u class="nb-im no"></u>${hepsi ? 'normalde' : 'bu düzende normali'} %${N[2]}, altın ${onde ? 'öndeyken' : 'gerideyken'} %${d[2]} (12 ay)`,
    `<p>2001'den beri, altın 12 ayda PPF'nin ${onde ? 'önündeyken' : 'gerisindeyken'}${hepsi ? '' : ` ve ${nbSozD(TB.mod)}`}, sonraki aylarda PPF'yi hangi sıklıkta geçti?</p>${c3.map((x, i) => bks(`${x} sonra`, `%${d[i]}`, '', `normalde %${N[i]}`)).join('')}<div class="yol-k">${TB.v.n[0]} ay, ${TB.v.n[1]} ayrı dönem. 2010 öncesinin PPF getirisi gecelik faizden tahmindir. Yalnız 2010 sonrasında, bütün yıllar: öndeyken %88, gerideyken %55.</div>
    ${hepsi ? '' : `<h4>Bütün yıllara bakınca</h4>${c3.map((x, i) => bks(`${x} sonra`, `%${hd.p[i]}`, '', `normalde %${HP.normal[i]}`)).join('')}<div class="yol-k">Bu sayımın çoğu, faizin enflasyonun altında tutulduğu yıllardan geliyor. O yıllarda PPF'yi geçmek kolaydı.</div>`}`, hepsi ? null : ['altin3', 'altin6', 'altin12']);
  const ih = O.ih ? nbIhtimal('aIh', 'Boştaki para altına geçer mi?', c3.map((x, i) => [`${x} içinde`, O.ih[i], O.ih[i]]), nbSozler(O.ih, c3),
    `<p>Sistemin altın kuralı: ay sonunda altın fonunun 12 aylık net getirisi PPF'yi en az ${virgul(cfg('idleMarginPts', 5), 0)} puan geçerse para altına geçer. Bunun olma ihtimali:</p>${c3.map((x, i) => bks(`${x} içinde`, nbPay(O.ih[i]))).join('')}<div class="yol-k">Gram altın için bugünkü dalgalanmayla 4.000 olası yol kurulur, PPF'nin bugünkü hızla sürdüğü varsayılır. Faiz enflasyonun altına inerse de altına geçilir; bu ihtimal hesaba dahil değil.</div><div class="yol-k"><b>Tuttu mu?</b> 2010'dan beri normal orandan belirgin iyi bildi, ama PPF'de geçen yalnız 50 kadar ay var. Örnek az, kaba bir fikir say.</div>`, ['gec3', 'gec6', 'gec12']) : '';
  const ar = nbAralikGit('Gram altın nerede olur?', "1 ay sonrası, BIST100 ile yan yana: Öngörü'de");
  const bek = T ? `${kisaTarih(T.date)} kapanışında gram altın ${num(T.need)} TL'nin ${T.side === 'giris' ? 'üstündeyse para altına geçer' : 'altındaysa para PPF\'ye döner'} (şimdi ${num(T.now)}, ${T.pct >= 0 ? `%${nf(0).format(T.pct)} yükselmeli` : `%${nf(0).format(-T.pct)} düşmeli`}).${T.side === 'giris' && R && R.real >= 0 ? ' Faiz enflasyonun altına inerse de geçer.' : ''}` : '';
  return `<div class="card" id="altinnabiz">${kb('Altın nabzı', { i: bi('anabiznot', 'Altın nabzı', NB_NOT('Altının')) })}${ucSatir(`Altın PPF'nin ${onde ? 'önünde' : 'gerisinde'}. ${ruzgar}`, anAltinNeden(O, t, uf, df), anAltin())}${nbAltinDegisti(O, t)}${nbKart('Önümüzdeki dönem')}${nbSecim()}${gec}${ih}${ar}${bek ? `<div class="nb-k"><b>Tablo ne zaman değişir?</b> ${bek}</div>` : ''}${nbSenAltin(O)}${nbKarneAltin()}${nbKart('Göstergeler')}${h.join('')}</div>`;
}

/* ---------- konut nabzı (Kıyas > Evim) ---------- */
/* Fiyatın hızı ve kredi faizinin yönüne göre sonrasında ne oldu? a: 6 ay, b: 12 ay → [enflasyonu geçme %, ortanca reel %, TL ortanca %, TL düşme %]; n: [ay (6 ay sonrası belli), ayrı dönem, ay (12 ay sonrası belli)].
   2010-2026. Hız, ocak etkisi ayıklanmış enflasyona göre (EK 44 D, EK 47). geri: fiyat enflasyonun gerisinde, kredi faizine bakmadan (faiz enflasyonun üstündeyken «faiz de yükselmiş» tek ay var). ongoru.py'deki ORAN ile aynı kalmalı. */
const NB_KONUT = {
  ist: {
    hepsi: { iyi: { a: [86, 4.5, 10.8, 0], b: [84, 9.4, 23.9, 0], n: [113, 6, 113] }, orta: { a: [32, -0.9, 9.6, 3], b: [34, -2.6, 17.9, 6], n: [38, 7, 32] }, kotu: { a: [15, -5.3, 6.4, 18], b: [22, -8.1, 12.6, 15], n: [40, 6, 40] }, normal: [60, 62] },
    arti: { iyi: { a: [78, 3.2, 9.5, 0], b: [65, 5.9, 18.5, 0], n: [23, 8, 23] }, geri: { a: [37, -0.5, 12.6, 0], b: [23, -2.8, 26.3, 0], n: [19, 3, 13] }, normal: [60, 50] },
    eksi: { iyi: { a: [88, 4.8, 11.2, 0], b: [89, 9.6, 24.0, 0], n: [90, 8, 90] }, orta: { a: [25, -1.8, 3.8, 5], b: [40, -3.9, 6.9, 10], n: [20, 7, 20] }, kotu: { a: [15, -5.3, 6.3, 18], b: [23, -8.2, 11.8, 15], n: [39, 5, 39] }, normal: [60, 65] }
  },
  tr: {
    hepsi: { iyi: { a: [81, 3.2, 7.5, 0], b: [78, 4.7, 15.3, 0], n: [116, 10, 116] }, orta: { a: [32, -0.8, 7.3, 3], b: [44, -1.2, 14.4, 0], n: [38, 10, 32] }, kotu: { a: [22, -2.7, 6.2, 3], b: [30, -3.0, 12.4, 0], n: [37, 5, 37] }, normal: [60, 63] },
    arti: { iyi: { a: [69, 1.4, 9.7, 0], b: [50, 0.1, 24.7, 0], n: [26, 8, 26] }, geri: { a: [19, -2.9, 11.6, 0], b: [30, -5.1, 23.7, 0], n: [16, 4, 10] }, normal: [50, 44] },
    eksi: { iyi: { a: [84, 3.5, 7.2, 0], b: [87, 4.9, 15.3, 0], n: [90, 9, 90] }, orta: { a: [41, -0.3, 5.7, 5], b: [50, 0.2, 10.9, 0], n: [22, 9, 22] }, kotu: { a: [22, -2.7, 6.2, 3], b: [30, -3.0, 12.4, 0], n: [37, 5, 37] }, normal: [62, 67] }
  }
};
/* Ocak etkisi: zamlar enflasyonu her ocakta sıçratır (2022-2026 ortalaması %6,9; öbür aylar %2,9) ve konut o aylarda olduğundan yavaş görünür.
   Her aydan, yılın o ayına özgü fazlalık düşülür: son 7 yılın ortancası, yalnız geçmiş veriyle. ongoru.py mevsim_payi ile aynı. */
function nbMevsim(F, i) {
  const m = (q) => Math.log(F[q] / F[q - 1]), g = []; for (let y = 1; y <= 7; y++) { const j = i - 12 * y; if (j - 7 < 0 || j + 6 > i) continue; let t = 0; for (let q = j - 6; q < j + 6; q++) t += m(q); g.push(m(j) - t / 12); }
  if (g.length < 2) return 0; g.sort((a, b) => a - b); const n = g.length; return n % 2 ? g[(n - 1) / 2] : (g[n / 2 - 1] + g[n / 2]) / 2;
}
function nbHiz3(C, k, T) { // evin son 3 aydaki hızı, ocak etkisi ayıklanmış enflasyona göre, %
  const B = gcSeri(C), kay = B.ay.length - (C.iT + 1), F = B.S.tufe, P = C.K.s[k], i = T + kay; return (P[T] / P[T - 3] / (F[i] / F[i - 3]) * Math.exp(nbMevsim(F, i) + nbMevsim(F, i - 1) + nbMevsim(F, i - 2)) - 1) * 100;
}
function konutNabzi(C) {
  const O = nbOn().konut, k = KY.hedef; if (!O || !O[k] || !O.kredi || !C.mevcut.includes(k)) return '';
  const Y = O[k], P = C.K.s[k], F = C.K.s.tufe, T = C.iT, kr = O.kredi.seri, n = kr.length; if (T < 60 || n < 24) return '';
  const yer = k === 'tr' ? 'Türkiye' : 'İstanbul', yerde = k === 'tr' ? "Türkiye'de" : "İstanbul'da", reel = (w) => (P[T] / P[T - w] / (F[T] / F[T - w]) - 1) * 100, nom = (w) => (P[T] / P[T - w] - 1) * 100, sonD = (a) => a[a.length - 1];
  const r3 = nbHiz3(C, k, T), hiz = r3 > 0, f = kr[n - 1] - kr[n - 7], fy = f <= -1 ? 1 : f >= 1 ? -1 : 0, durum = hiz ? 'iyi' : fy < 0 ? 'kotu' : 'orta', TB = nbTab(NB_KONUT[k], durum), S = TB.v, N = TB.N, HP = NB_KONUT[k].hepsi, hepsi = TB.mod === 'hepsi', hf = O.kredi.hafta, simdiF = hf ? hf.v : kr[n - 1];
  const dz = []; for (let i = 0; i <= T; i++) dz.push(P[i] > 0 && F[i] > 0 ? P[i] / F[i] : null); const zi = dz.reduce((p, v, i) => (v !== null && v > dz[p] ? i : p), 0), dus = (dz[T] / dz[zi] - 1) * 100, ort5 = dz.slice(-60).reduce((p, v) => p + v, 0) / 60;
  // önümüzdeki dönem
  const sart = hiz ? 'fiyat 3 ayda enflasyonu geçmişken' : fy < 0 ? 'fiyat enflasyonun gerisinde ve kredi faizi yükselmişken' : 'fiyat enflasyonun gerisindeyken, kredi faizi yükselmemişken';
  const sartS = TB.yakin ? 'fiyat enflasyonun gerisindeyken' : sart, yakin = TB.yakin && durum === 'kotu' ? '<div class="yol-k"><b>Tam benzeri yok:</b> kredi faizi de yükselmişken böyle ' + (k === 'tr' ? 'hiç ay yok' : 'yalnız 1 ay var') + '. Bu yüzden fiyatın enflasyonun gerisinde kaldığı ayların hepsi sayıldı.</div>' : '';
  const ih = nbIhtimal('kIh', 'Fiyat enflasyonu geçer mi?', [['6 ayda', S.a[0], S.a[0], N[0]], ['12 ayda', S.b[0], S.b[0], N[1]]], `<u class="nb-im no"></u>${hepsi ? 'normalde' : 'bu düzende normali'} %${N[0]}. Böyle ${S.n[1]} ayrı dönemde 6 ay sonrasının ortancası reel ${nbIsaretli(S.a[1], 1)}`,
    `<p>2010'dan beri ${yerde}, ${sartS}${hepsi ? '' : ` ve ${nbSozD(TB.mod)}`}, sonrasında ne oldu?</p>${bks('6 ay sonra enflasyonu geçti', `%${S.a[0]}`, '', `normalde %${N[0]}`)}${bks('6 ay sonra reel, ortanca', nbIsaretli(S.a[1], 1), kySinif(S.a[1]))}${bks('12 ay sonra enflasyonu geçti', `%${S.b[0]}`, '', `normalde %${N[1]}`)}${bks('12 ay sonra reel, ortanca', nbIsaretli(S.b[1], 1), kySinif(S.b[1]))}
    <div class="yol-k"><b>TL olarak:</b> aynı dönemlerde fiyat 6 ayda ortanca ${nbIsaretli(S.a[2], 1)} arttı${S.a[3] ? `, ayların %${S.a[3]} kadarında düştü` : ', hiç düşmedi'}. ${S.a[1] < 0 ? 'Yani kayıp çoğu zaman TL fiyatın düşmesiyle değil, enflasyonun gerisinde kalmasıyla oluyor.' : ''}</div>
    ${yakin}<div class="yol-k">${S.n[0]} ay${S.n[2] !== S.n[0] ? ` (12 ay sonrası belli olan ${S.n[2]})` : ''}, ama yalnız ${S.n[1]} ayrı dönem. ${yer} geneli değerleme endeksidir; tek bir dairenin fiyatı ve pazarlığı farklı olabilir. Sayısal fiyat tahmini de denedim, aralığı yeterince tutmadı (%50), bu yüzden göstermiyorum.</div>
    ${hepsi ? '' : `<h4>Bütün yıllara bakınca</h4>${bks('6 ay sonra enflasyonu geçti', `%${HP[durum].a[0]}`, '', `${HP[durum].n[0]} ay; normalde %${HP.normal[0]}`)}${bks('12 ay sonra enflasyonu geçti', `%${HP[durum].b[0]}`, '', `normalde %${HP.normal[1]}`)}<div class="yol-k">Bu ayların neredeyse hepsi faizin enflasyonun altında tutulduğu yıllardan.</div>`}`, hepsi ? null : [`${k}6`, `${k}12`]);
  // göstergeler
  const h = [], y5 = (a) => a.slice(-60);
  h.push(nbSatir('kHiz', 'Fiyat ne kadar hızlı?', nbIsaretli(r3, 1), hiz ? 'up' : 'dn', `son 3 ayda enflasyona göre, ocak etkisi ayıklanmış; TL olarak ${nbIsaretli(nom(3), 1)}`,
    `${nbCizgi([{ a: dz.slice(0, T + 1), renk: 'var(--txt)' }], `${yer} konut fiyatı, enflasyondan arındırılmış`, kyAy(C.K.ay[0]), kyAy(C.K.ay[T]))}${bks('Son 3 ay, reel', nbIsaretli(r3, 1), kySinif(r3), `ocak etkisi ayıklanmadan ${nbIsaretli(reel(3), 1)}`)}${bks('Son 6 ay, reel', nbIsaretli(reel(6), 1), kySinif(reel(6)))}${bks('Son 12 ay, reel', nbIsaretli(reel(12), 1), kySinif(reel(12)))}<div class="yol-k"><b>Ocak etkisi nedir?</b> Ücret ve vergi zamları enflasyonu her ocakta sıçratır: 2022'den beri ocak ortalama %6,9, öbür aylar %2,9. Konut o üç ayda olduğundan yavaş görünür. Bu yüzden her aydan, yılın o ayına özgü fazlalık düşülür.</div>`, grMini(y5(dz))));
  const kat = (yf) => { const i = yf / 1200; return (1 - Math.pow(1 + i, -120)) / i; }, dahaCok = (kat(30) / kat(simdiF) - 1) * 100;
  let yerinde = ''; if (fy < 0) for (let j = 1; j <= 6; j++) if (simdiF - kr[n - 7 + j] < 1) { yerinde = kyAy((() => { const t = Number(O.son.slice(0, 4)) * 12 + Number(O.son.slice(5)) - 1 + j; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; })()); break; }
  h.push(nbSatir('kFaiz', 'Kredi faizi hangi yönde?', fy < 0 ? 'Yükseldi' : fy > 0 ? 'Düştü' : 'Yatay', fy < 0 ? 'dn' : fy > 0 ? 'up' : '', `yıllık %${nf(1).format(simdiF)}, 6 ay önce %${nf(1).format(kr[n - 7])}`,
    `${nbCizgi([{ a: kr, renk: 'var(--txt)' }], 'Konut kredisi faizi, yıllık', kyAy(O.kredi.bas), kyAy(O.son))}<div class="yol-k">Bankaların o hafta kullandırdığı TL konut kredilerinin ortalama yıllık faizi${hf ? ` (${kisaTarih(hf.t)} haftası %${nf(1).format(hf.v)})` : ''}. Masraf ve sigorta dahil değil.</div>${yerinde ? `<div class="yol-k"><b>Faiz bugünkü yerinde kalırsa</b> ${yerinde} verisinde bu gösterge olumsuz olmaktan çıkar.</div>` : ''}
    ${simdiF > 32 ? `<div class="yol-k"><b>Aynı taksitle ne kadar kredi?</b> 10 yıl vadede faiz %${nf(0).format(simdiF)} yerine %30 olsa, aynı taksitle %${nf(0).format(dahaCok)} daha çok kredi çekilebilir. Faiz indiğinde talebin canlanması bu yüzden.</div>` : ''}`, grMini(y5(kr))));
  const s = sonD(Y.satis), p = sonD(Y.pay), pO = Y.pay[Y.pay.length - 13], kira = sonD(Y.kira);
  h.push(nbSatir('kSatis', 'Satışlar canlı mı?', nbIsaretli(s), '', 'son 3 ay, geçen yılın aynı aylarına göre',
    `${nbCubuk(Y.satis, 'Konut satışı, 3 aylık toplamın yıllık değişimi, son 5 yıl', '5 yıl önce', kyAy(O.son))}${bks('Ayda satılan konut', num(Y.son3), '', 'son 3 ayın ortalaması')}${bks('İpotekli satışın payı', `%${nf(0).format(p)}`, '', `bir yıl önce %${nf(0).format(pO)}`)}<div class="yol-k">TÜİK, tapuda devredilen konut sayısı.</div>`, grMini(Y.satis)));
  if (kira !== undefined && kira !== null) h.push(nbSatir('kKira', 'Kira mı hızlı, fiyat mı?', kira > nom(12) ? 'Kira' : 'Fiyat', '', `yeni kiralar 12 ayda ${nbIsaretli(kira)}, fiyat ${nbIsaretli(nom(12))}`,
    `${nbCizgi([{ a: Y.kira, renk: 'var(--txt)' }, { a: Y.kira.map((_, i) => { const q = T - (Y.kira.length - 1 - i); return q >= 12 ? (P[q] / P[q - 12] - 1) * 100 : null; }), renk: 'var(--gold)', kes: true }], 'Yıllık kira ve fiyat artışı, son 4 yıl', '4 yıl önce', kyAy(O.son))}<div class="nb-l"><span><i style="background:var(--txt)"></i>yeni kira, yıllık</span><span><i style="background:var(--gold)"></i>konut fiyatı, yıllık</span></div><div class="yol-k">Merkez Bankası'nın Yeni Kiracı Kira Endeksi: yeni yapılan sözleşmeler. Kira fiyattan hızlıysa evin kira getirisi yükselir.</div>`, grMini(Y.kira)));
  h.push(nbSatir('kPah', 'Konut pahalı mı?', dz[T] < ort5 ? 'Ucuz' : 'Pahalı', '', `enflasyona göre zirvesinin %${nf(0).format(Math.abs(dus))} altında`,
    `${bks('Zirve ayı', kyAy(C.K.ay[zi]))}${bks('Zirveye göre, reel', nbIsaretli(dus), kySinif(dus))}${bks('Son 5 yılın ortalamasına göre', nbIsaretli((dz[T] / ort5 - 1) * 100), kySinif(dz[T] - ort5))}${Y.m2 ? bks('Ortanca metrekare fiyatı', `<span class="nw">${num(Y.m2[1])} TL</span>`, '', `${AYLAR[Number(Y.m2[0].slice(5)) - 1]}–${AYLAR[Number(Y.m2[0].slice(5)) + 1]} ${Y.m2[0].slice(0, 4)}`) : ''}<div class="yol-k">«Ucuz» ve «pahalı» yalnız kendi son 5 yılına göredir; gelirine ya da kredi taksitine göre değil.</div>`, grMini(y5(dz))));
  // ne değişirse? bir sonraki ayın eşiği: son 3 ayın fiyat artışı enflasyonu geçsin
  const BG = gcSeri(C), kay = BG.ay.length - (C.iT + 1), FU = BG.S.tufe.slice(), iB = T + kay, enf1 = F[T] / F[T - 1]; FU[iB + 1] = FU[iB] * enf1; // gelecek ay enflasyon son aydaki gibi sayılır
  const esik = hiz ? null : (FU[iB + 1] / FU[iB - 2] / (P[T] / P[T - 2]) * Math.exp(-nbMevsim(FU, iB + 1) - nbMevsim(FU, iB) - nbMevsim(FU, iB - 1)) - 1) * 100, sonrakiAy = AYLAR[Number(C.K.ay[T].slice(5)) % 12];
  const bek = hiz ? 'Fiyat 3 ay üst üste enflasyonun gerisinde kalırsa ya da kredi faizi yeniden yükselirse tablo zayıflar.' : `${sonrakiAy} ayında fiyat en az %${nf(1).format(Math.max(0, esik))} artarsa (son ay ${nbIsaretli(nom(1), 1)}) yeniden enflasyonun önüne geçer.${yerinde ? ` Kredi faizi bugünkü yerinde kalırsa faiz tarafı ${yerinde} verisinde düzelir.` : ''}`;
  return `<div class="card" id="konutnabiz">${kb('Konut nabzı', { i: bi('knabiznot', 'Konut nabzı', NB_NOT('Konut piyasasının')), sag: `${yer}, ${kyAy(O.son)}` })}${ucSatir(`${yerde} fiyat enflasyonun ${hiz ? 'önünde' : 'gerisinde'}, kredi faizi ${fy < 0 ? '6 ay öncesinden yüksek' : fy > 0 ? '6 ay öncesinden düşük' : '6 ay öncesiyle aynı yerde'}.`, anKonutNeden(f, simdiF, kr[n - 7], sonD(Y.satis), sonD(Y.pay)), anKonut(durum, S, N))}${nbKonutDegisti(C, k, kr)}${nbKart('Önümüzdeki dönem')}${nbSecim()}${ih}<div class="nb-k"><b>Tablo ne zaman değişir?</b> ${bek}</div>${nbSenKonut(C, k, kr)}${nbKarneAylik('kKonut', k, 'fiyat enflasyonu geçer mi?')}${nbKart('Göstergeler')}${h.join('')}</div>`;
}
