/* Ay raporu ve yılın özeti (#rapor). Telefonda hesaplanır: aylık seriler kiyas.json, süren ay data.json, olaylar olaylar.json, portföy yalnız bu telefonda.
   Yalnız gösterir, kararı değiştirmez. ongoru.js'ten sonra yüklenir. */
'use strict';

const RP = { ay: null, yil: false }; // açık ay; yil: yılın özeti
const rpEk = (a, n) => { const t = Number(a.slice(0, 4)) * 12 + Number(a.slice(5)) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const rpAy = (a) => `${AYLAR[Number(a.slice(5)) - 1]} ${a.slice(0, 4)}`, rpSim = () => D.dataDate.slice(0, 7), RP_VAR = ['bist', 'altin', 'usd', 'ppf'];
function rpSonIsGunu(a) { const d = new Date(Number(a.slice(0, 4)), Number(a.slice(5)), 0); while (!isGunu(d)) d.setDate(d.getDate() - 1); return iso(d); }
const rpBitti = (a) => a < rpSim() || (a === rpSim() && D.dataDate >= rpSonIsGunu(a)); // ayın son iş günü kapandı mı?
function rpDeger(k, a) { // ay sonu değeri; süren ayda bugünkü değer. Dönen: [değer, kesin mi]
  const K = KIYAS, i = K ? K.ay.indexOf(a) : -1, v = i >= 0 && K.s[k] ? K.s[k][i] : null; if (v !== null && v !== undefined) return v; if (a !== rpSim()) return null; const O = nbOn();
  if (k === 'bist') return D.market.xu100; if (k === 'altin') return D.gold && D.gold.today ? D.gold.today.gram : null; if (k === 'usd') return O.dolar ? O.dolar.p : null;
  return null;
}
function rpPpf(a, b) { // günlük faizden; stopaj sonda düşülür (Portföy ekranındaki «bu yıl PPF» ile aynı hesap)
  const P = D.ppf && D.ppf.idx; if (!P) return null; const g = (x) => { const s = iso(new Date(Number(x.slice(0, 4)), Number(x.slice(5)), 0)), t = x === rpSim() ? D.dataDate : s; return P.v[Math.round((parseIso(t) - parseIso(P.from)) / 864e5)]; }, x = g(a), y = g(b);
  return x && y ? (y / x - 1) * (100 - cfg('stopajPct', 17.5)) : null;
}
const rpDeg = (k, a, b) => { const p = k === 'ppf' ? rpPpf(a, b) : null; if (p !== null) return p; const x = rpDeger(k, a), y = rpDeger(k, b); return x && y ? (y / x - 1) * 100 : null; };
const rpY = (x, d = 1) => (Math.abs(x) < 0.05 ? '%0' : nbIsaretli(x, d));
const RP_AD = { bist: 'BIST100', altin: 'Gram altın', usd: 'Dolar', ppf: 'PPF', ist: 'İstanbul konut', tr: 'Türkiye konut', tufe: 'Enflasyon' };
function rpAylar() { return KIYAS ? KIYAS.ay.filter((a) => a >= '2018-01' && a < rpSim()).concat(rpSim()) : [rpSim()]; }
function rpCubuk(L, ref) { // [[ad, %, renk]]: sıfırdan iki yana çubuk; ref: enflasyon çizgisi
  const lo = Math.min(0, ...L.map((x) => x[1])), hi = Math.max(1, ref || 0, ...L.map((x) => x[1])), y = (v) => (v - lo) / (hi - lo) * 100, z = y(0), neg = lo < -0.05; // sıfırın yeri en kötüye göre kayar
  return `<div class="rp-c">${L.map(([ad, v, r]) => `<div><span>${ad}</span><span class="rp-i"><i style="background:${r};${v >= 0 ? `left:${z.toFixed(1)}%` : `right:${(100 - z).toFixed(1)}%`};width:${Math.max(0.8, Math.abs(y(v) - z)).toFixed(1)}%"></i>${neg ? `<s style="left:${z.toFixed(1)}%"></s>` : ''}${ref ? `<u style="left:${y(ref).toFixed(1)}%"></u>` : ''}</span><b class="${Math.abs(v) < 0.05 ? '' : kySinif(v)}">${rpY(v)}</b></div>`).join('')}</div>`;
}
function rpOlaylar(a, b, n) { // en çok oynatan olaylar; tarih sırasıyla
  const L = OL.filter((o) => o.k !== 'karar' && o.t.slice(0, 7) >= a && o.t.slice(0, 7) <= b && o.t <= D.dataDate), et = (o) => { const e = GRF && GRF.ol && GRF.ol[o.t + (o.g ? 'g' : '')], s = e ? Object.values(e).flat(3).filter((x) => typeof x === 'number').map(Math.abs) : []; return s.length ? Math.max(...s) : 0; };
  return L.map((o) => [o, et(o)]).sort((x, y) => y[1] - x[1]).slice(0, n).map((x) => x[0]).sort((x, y) => (x.t < y.t ? -1 : 1));
}
const rpKararlar = (a, b) => OL.filter((o) => o.k === 'karar' && o.t.slice(0, 7) >= a && o.t.slice(0, 7) <= b && o.t <= D.dataDate); // devlet kararları ayrı listelenir: fiyat etkisiyle sıralanmaz
const rpOlay = (L, on) => L.map((o, i) => `<button class="rp-o" ${kt(`rpo_${on}${i}`, olBaslik(o), () => olIc(o, o.y === 'k') + olNot(o.y === 'k'))}><span class="tk-t"><b>${Number(o.t.slice(8))}</b>${AY3[Number(o.t.slice(5, 7)) - 1]}</span><span><b>${o.ad}</b><small>${o.m}</small></span></button>`).join('');
function rpAyKart(a) {
  const o = rpEk(a, -1), L = RP_VAR.map((k) => [k, rpDeg(k, o, a)]).filter((x) => x[1] !== null).sort((x, y) => y[1] - x[1]), K = L.concat([KY.hedef].map((k) => [k, rpDeg(k, o, a)]).filter((x) => x[1] !== null)).sort((x, y) => y[1] - x[1]), enf = rpDeg('tufe', o, a), bit = rpBitti(a), bu = a === rpSim();
  if (!L.length) return '<div class="card"><div class="small sub">Bu ayın verisi henüz yok.</div></div>'; const en = K[0], son = K[K.length - 1], E = rpOlaylar(a, a, 4), xu = L.find((x) => x[0] === 'bist');
  const ne = `${bit ? 'Ayın' : 'Şimdiye kadar ayın'} birincisi ${RP_AD[en[0]]} (${rpY(en[1])}), sonuncusu ${RP_AD[son[0]]} (${rpY(son[1])}).`;
  const ben = enf !== null ? `Aylık enflasyon ${nbIsaretli(enf, 1)}. ${K.filter((x) => x[1] > enf).length ? `Alım gücünü artıranlar: ${K.filter((x) => x[1] > enf).map((x) => RP_AD[x[0]]).join(', ')}.` : 'Hiçbiri alım gücünü artırmadı.'}` : bu && !bit ? 'Ayın enflasyonu gelecek ayın başında açıklanır; alım gücü o zaman belli olur.' : 'Ayın enflasyonu henüz açıklanmadı.';
  let h = `<div class="card">${kb(bit ? 'Kim kazandı?' : 'Kim önde?', { sag: `${kisaTarih(rpSonIsGunu(o))} – ${bu ? kisaTarih(D.dataDate) : kisaTarih(rpSonIsGunu(a))}` })}${ucSatir(ne, '', ben)}${rpCubuk(K.map(([k, v]) => [RP_AD[k], v, KY_RENK[k]]), enf)}${enf !== null ? '<div class="nb-a" style="margin-top:10px"><u class="nb-im"></u>kırmızı çizgi: aylık enflasyon</div>' : ''}</div>`;
  if (E.length) h += `<div class="card">${kb('Ne oldu?')}${rpOlay(E, 'a')}</div>`;
  const KR = rpKararlar(a, a); if (KR.length) h += `<div class="card">${kb('Devlet ne karar aldı?')}${rpOlay(KR, 'ak')}</div>`;
  const P = pfOku(), H = aylikHarita(P)[a], pf = H !== undefined && H !== null ? (() => { const p = L.find((x) => x[0] === 'ppf'); return `<div class="row"><span class="sub">Portföyün</span><b class="${kzSinif(H)}">${pct(H)}</b></div>${p ? `<div class="row"><span class="sub">Hepsi PPF'de dursaydı</span><b>${pct(p[1])}</b></div>` : ''}${xu ? `<div class="row"><span class="sub">BIST100</span><b class="${kzSinif(xu[1])}">${pct(xu[1])}</b></div>` : ''}`; })() : '';
  if (pf) h += `<div class="card">${kb('Senin ayın')}${pf}</div>`;
  if (bu || a === rpVarsayilan()) { // yalnız son ay: öngörü ve önümüzdeki ay
    const B = nbOn().karne, t = (ad, k) => { if (!k || !k.lo) return ''; const i = k.v.reduce((p, x, j) => (x === null ? p : j), -1); if (i < 0) return ''; const ok = k.v[i] >= k.lo[i] && k.v[i] <= k.hi[i]; return `<div class="row"><span class="sub">${ad}<em class="tk-e">1 ay önce ${nbYuv(k.lo[i])} – ${nbYuv(k.hi[i])} denmişti, ${num(k.v[i])} oldu</em></span><b class="${ok ? 'up' : 'dn'}">${ok ? 'tuttu' : 'tutmadı'}</b></div>`; }, s = B ? t('BIST100', B.b1) + t('Gram altın', B.a1) : '';
    if (s) h += `<div class="card">${kb('Bir ay önce ne demiştik?')}${s}</div>`;
    const V = degerleme(P), G = tkOlaylar(V, null, 40).filter((q) => q.t > D.dataDate && !/kapalı|yarım/.test(q.ad)).slice(0, 5), g = otGorunum();
    h += `<div class="card">${kb(bit ? 'Önümüzdeki ay' : 'Sırada ne var?')}${g ? `<p class="ky-bzo" style="margin-top:0">${g.bir}</p>` : ''}${G.map((q) => `<div class="row"><span class="sub">${q.ad}</span><b>${kisaTarih(q.t)}</b></div>`).join('')}</div>`;
  }
  return h;
}
function rpYilKart(y) {
  const a0 = `${y - 1}-12`, son = rpAylar().filter((a) => a.startsWith(String(y))).pop(); if (!son) return ''; const tam = son === `${y}-12` && rpBitti(son), ts = KIYAS ? KIYAS.ay.filter((a, i) => a.startsWith(String(y)) && KIYAS.s.tufe[i]).pop() : null, enf = ts ? rpDeg('tufe', a0, ts) : null, V = RP_VAR.concat(KY.hedef);
  const A = rpAylar().filter((a) => a > a0 && a <= son).reverse(), L = V.map((k) => { const s = A.find((a) => rpDeg(k, a0, a) !== null); return [k, s ? rpDeg(k, a0, s) : null, s]; }).filter((x) => x[1] !== null).sort((p, q) => q[1] - p[1]); if (L.length < 3 || enf === null) return `<div class="card"><div class="small sub">${y} yılının ilk enflasyonu şubat başında açıklanır; özet o zaman dolmaya başlar.</div></div>`;
  const ay = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`), es = Object.fromEntries(V.map((k) => [k, rpDeg(k, a0, ts)])), g = L.filter((x) => es[x[0]] !== null && es[x[0]] > enf), eksik = ts !== son, tad = `${AYLAR[Number(ts.slice(5)) - 1].toLocaleLowerCase('tr')} sonuna kadar`, pr = es.ppf === null ? null : ((1 + es.ppf / 100) / (1 + enf / 100) - 1) * 100; // enflasyonla kıyas hep aynı aylar üzerinden
  const uc = ucSatir(`${y} yılının ${tam ? 'birincisi' : 'şu ana kadarki birincisi'} ${RP_AD[L[0][0]]}: 100 TL ${Math.round(100 + L[0][1])} TL oldu.`, `${eksik ? buyukHarf(tad) : 'Yıl boyunca'} %${virgul(enf, 1)}. ${g.length ? `Onu geçen: ${g.map((x) => RP_AD[x[0]]).join(', ')}.` : 'Hiçbiri onu geçemedi.'}`, pr !== null ? `Para PPF'de dursaydı alım gücü ${eksik ? `${tad} ` : ''}%${virgul(Math.abs(pr), 1)} ${pr >= 0 ? 'artardı' : 'azalırdı'}.` : '').replace('Neden?', 'Enflasyon');
  const mx = 12, hc = (v) => (v === null ? '<span class="ot-h bos">–</span>' : `<span class="rp-h" style="background:rgba(${v >= 0 ? '98,214,151' : '242,131,119'},${Math.min(0.62, 0.08 + Math.abs(v) / mx * 0.54).toFixed(2)})">${gcIsaret(v)}</span>`);
  const isi = V.map((k) => `<div class="rp-t"><span>${GC_KISA[k]}</span>${ay.map((a) => hc(a > son ? null : rpDeg(k, rpEk(a, -1), a))).join('')}</div>`).join('');
  const E = rpOlaylar(`${y}-01`, `${y}-12`, 7), S = GECMIS && GECMIS.yillik && GECMIS.yillik[0].nom, si = y - 2010, ge = S && S[si] !== undefined ? gecmisEgri(ayar.kom()).eg : null, g0 = ge ? GECMIS.ay.indexOf(a0) : -1, g1 = ge ? (GECMIS.ay.indexOf(son) < 0 ? GECMIS.ay.length - 1 : GECMIS.ay.indexOf(son)) : -1, sis = g0 >= 0 && g1 > g0 ? (ge[g1] / ge[g0] - 1) * 100 : null;
  const H = aylikHarita(pfOku()), pa = ay.filter((a) => H[a] !== undefined && H[a] !== null), pf = pa.length ? (pa.reduce((c, a) => c * (1 + H[a] / 100), 1) - 1) * 100 : null, O = typeof THV === 'function' && THV() && y === Number(D.dataDate.slice(0, 4)) ? THV() : null;
  return `<div class="card">${kb(`${y} özeti`, { sag: tam ? 'yıl bitti' : `${kisaTarih(D.dataDate)} itibarıyla` })}${uc}${rpCubuk(L.map(([k, v]) => [RP_AD[k], v, KY_RENK[k]]), enf)}<div class="nb-a" style="margin-top:10px"><u class="nb-im"></u>kırmızı çizgi: ${eksik ? `${tad} enflasyon` : 'enflasyon'}${L.filter((x) => x[2] !== son).map((x) => (eksik && x[2] === ts ? '; konut da aynı aya kadar' : `; konut ${AYLAR[Number(x[2].slice(5)) - 1].toLocaleLowerCase('tr')} sonuna kadar`)).join('')}</div></div>
    <div class="card">${kb('Ay ay', { sag: 'TL olarak, %' })}<div class="rp-t h"><span></span>${ay.map((a) => `<span>${AY3[Number(a.slice(5)) - 1].charAt(0)}</span>`).join('')}</div>${isi}</div>
    ${E.length ? `<div class="card">${kb('Yılı ne belirledi?')}${rpOlay(E, 'y')}</div>` : ''}${rpKararlar(`${y}-01`, `${y}-12`).length ? katla('rpkarar', 'Devlet ne karar aldı?', `${rpKararlar(`${y}-01`, `${y}-12`).length} karar`, rpOlay(rpKararlar(`${y}-01`, `${y}-12`), 'yk')) : ''}
    ${sis !== null || pf !== null ? `<div class="card">${kb(pf !== null ? 'Sistem ve sen' : 'Sistem ne yapardı?')}${sis !== null ? `<div class="row"><span class="sub">Sistemin benzetimi<em class="tk-e">kurallar yıl boyunca uygulansaydı; gerçekte olacaktan biraz iyi gösterir</em></span><b class="${kzSinif(sis)}">${pct(sis)}</b></div>` : ''}${pf !== null ? `<div class="row"><span class="sub">Portföyün<em class="tk-e">${pa.length === 1 ? AYLAR[Number(pa[0].slice(5)) - 1] : `${AYLAR[Number(pa[0].slice(5)) - 1]}–${AYLAR[Number(pa[pa.length - 1].slice(5)) - 1]}`}</em></span><b class="${kzSinif(pf)}">${pct(pf)}</b></div>` : ''}<div class="row"><span class="sub">BIST100</span><b class="${kzSinif(L.find((x) => x[0] === 'bist')[1])}">${pct(L.find((x) => x[0] === 'bist')[1])}</b></div></div>` : ''}
    ${O ? `<div class="card">${kb(`${thAna(O.L.enf).h.slice(0, 4)} beklentileri`)}${ucSatir(`Uzmanlar enflasyonu ${thY(thAna(O.L.enf).o, 0)}, politika faizini ${thY(thAna(O.L.faiz).o, 0)}, doları ${num(thAna(O.L.dolar).o, 0)} TL bekliyor.`, '', otGorunum() ? otGorunum().bir : '')}<a class="lnk" href="#liste/beklenti">Tahminlerin tamamı ve güven puanları</a></div>` : ''}`;
}
function rpVarsayilan() { // ayın ilk 10 günü biten ayı, sonra süren ayı açar
  const s = rpSim(); return Number(bugunIso().slice(8)) <= 10 && !rpBitti(s) ? rpEk(s, -1) : s;
}
const rpYilVar = () => { const b = bugunIso(), m = Number(b.slice(5, 7)), g = Number(b.slice(8)); return m === 12 && g >= 20 ? Number(b.slice(0, 4)) : m === 1 && g <= 20 ? Number(b.slice(0, 4)) - 1 : null; }; // yılın özeti bu günlerde öne çıkar
function ekranRapor() {
  const alt = (location.hash || '').split('/')[1], A = rpAylar(); if (alt === 'yil') { RP.yil = true; } else if (alt === 'ay') RP.yil = false; if (!RP.ay) RP.ay = RP.yil && rpYilVar() ? `${rpYilVar()}-12` : rpVarsayilan(); const i = A.indexOf(RP.ay), y = Number(RP.ay.slice(0, 4)), ys = [...new Set(A.map((a) => Number(a.slice(0, 4))))], yi = ys.indexOf(y), ok = (d, v, ad) => `<button class="iconbtn" data-act="rpGit" data-v="${v || ''}"${v ? '' : ' disabled'} aria-label="${ad}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5'}"/></svg></button>`;
  const geri = '<a class="iconbtn" href="#bugun" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>', yAy = (q) => A.filter((a) => a.startsWith(String(q))).pop();
  const nav = RP.yil ? `${ok(-1, yi > 0 ? yAy(ys[yi - 1]) : '', 'Önceki yıl')}<b>${y}</b>${ok(1, yi < ys.length - 1 ? yAy(ys[yi + 1]) : '', 'Sonraki yıl')}` : `${ok(-1, A[i - 1], 'Önceki ay')}<b>${rpAy(RP.ay)}</b>${ok(1, A[i + 1], 'Sonraki ay')}`;
  return `${head('Rapor', RP.yil ? 'Yılın özeti' : rpBitti(RP.ay) ? 'Ayın özeti' : `Ay sürüyor, ${kisaTarih(D.dataDate)} itibarıyla`, geri)}<div class="seg ky-seg2" role="group" aria-label="Rapor"><button class="${RP.yil ? '' : 'on'}" aria-pressed="${!RP.yil}" data-act="rpTip" data-v="ay">Ay</button><button class="${RP.yil ? 'on' : ''}" aria-pressed="${RP.yil}" data-act="rpTip" data-v="yil">Yıl</button></div><div class="rp-n">${nav}</div>
    ${KIYAS ? (RP.yil ? rpYilKart(y) : rpAyKart(RP.ay)) : '<div class="card"><div class="small sub">Aylık veriler yükleniyor…</div></div>'}<div class="note ky-alt-not">Rakamlar TL olarak; masraf, vergi ve temettü hesapta yok. Geçmişi anlatır, yatırım tavsiyesi değildir.</div>`;
}
EKRAN.rapor = ekranRapor;
function rpSatir() { // Bugün › Takip'te tek satır
  const y = rpYilVar(), a = rpVarsayilan(), hazir = rpBitti(a); return `<a class="kr-git" href="#rapor/${y ? 'yil' : 'ay'}"><span class="ct">${y ? `Ay raporu ve ${y} özeti` : `${AYLAR[Number(a.slice(5)) - 1]} raporu`}</span><small>${y ? 'aç' : hazir ? 'hazır' : 'ay sürüyor'}</small></a>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="rpGit"],[data-act="rpTip"]'); if (!b || b.disabled) return;
  if (b.dataset.act === 'rpTip') { RP.yil = b.dataset.v === 'yil'; if (RP.yil && rpYilVar() && RP.ay > `${rpYilVar()}-12`) RP.ay = `${rpYilVar()}-12`; if (!RP.yil && RP.ay > rpSim()) RP.ay = rpSim(); history.replaceState(history.state, '', `#rapor/${b.dataset.v}`); } else if (b.dataset.v) RP.ay = b.dataset.v; ciz(); window.scrollTo(0, 0);
});
window.addEventListener('hashchange', () => { if (!(location.hash || '').startsWith('#rapor')) RP.ay = null; }); // sayfadan çıkınca yeniden son aydan başlar
