/* Grafikler: parmakla okunan çizgiler (BIST100, gram altın, portföy), geçmiş düşüşlerle kıyas, kârın kaynağı, sektör haritası.
   Veri: grafik.json ve data.json → harita (motor: grafik.py). Yalnız gösterir, kararı değiştirmez. app.js'ten sonra yüklenir. */
'use strict';

let GRF = null; const GR = {}; // GR: ekrandaki grafikler; parmak okuması buradan
function grUygula(g) {
  const s = (x) => x && ['g', 'h'].every((k) => x[k] && x[k].d0 && Array.isArray(x[k].v) && x[k].v.length > 20 && x[k].a.length === x[k].v.length && x[k].o.length === x[k].v.length);
  if (!(g && typeof g.t === 'string' && s(g.xu) && s(g.gram) && Array.isArray(g.acik))) return false; GRF = g; return true;
}
grUygula(store.get('grafik', null));
fetch('grafik.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((g) => { if (g && (!GRF || g.t !== GRF.t || !GRF.yan !== !g.yan || JSON.stringify(g.ol) !== JSON.stringify(GRF.ol)) && grUygula(g)) { store.set('grafik', g, true); if (window.BM_CIZ && !document.querySelector("#bk") && /^#(liste|altin|rapor)/.test(location.hash)) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });

const grGun = (t) => Date.parse(t + 'T00:00:00Z') / 864e5, grIso = (g) => new Date(g * 864e5).toISOString().slice(0, 10);
const grNw = (x) => `<span class="nw">${x}</span>`, grTarih = (t) => `${kisaTarih(t)} ${t.slice(0, 4)}`, grP = (x, d = 0) => `${x > 0.049 ? '+' : x < -0.049 ? '−' : ''}%${nf(d).format(Math.abs(x))}`;
function grAdimlar(lo, hi, n, log) { // eksende yuvarlak değerler
  if (log && hi / lo > 3) { const o = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v >= lo && v <= hi) o.push(v); } return o; }
  const h = (hi - lo) / n, b = 10 ** Math.floor(Math.log10(h)), a = [1, 2, 2.5, 5, 10].map((k) => k * b).find((k) => k >= h) || 10 * b, o = []; for (let v = Math.ceil(lo / a) * a; v <= hi + 1e-9; v += a) o.push(Math.abs(v) < 1e-9 ? 0 : v); return o;
}
/* o: { t:[gün], S:[{v,renk,w,kes,alan}], bant:[[g0,g1]], nokta:[{i,v,al}], log, H, y:(v)=>yazı, x:[[gün,yazı]], sifir, oku:(i)=>html } — ilk seri parmakla okunur
   yelpaze: [{g, lo, hi}] bugünden sonrası; okuY: (gün) => html · yan: { v, ad, y } ikinci çizgi, kendi ölçeğinde · olay: [{i, L}] işaretler (olay.js) */
function grCiz(id, o) {
  const W = 326, SAG = o.sag || 46, H = o.H || 170, pw = W - SAG, n = o.t.length, t0 = o.t[0], tb = o.t[n - 1], fan = o.yelpaze && o.yelpaze.length ? o.yelpaze : null, t1 = fan ? fan[fan.length - 1].g : tb, hep = o.S.flatMap((s) => s.v).concat(fan ? fan.flatMap((q) => [q.lo, q.hi]) : []).filter((v) => v !== null && isFinite(v));
  const f = o.log ? Math.log : (v) => v, a = f(Math.min(...hep)), b = f(Math.max(...hep)), pay = Math.max((b - a) * 0.06, 1e-6), lo = a - pay, hi = b + pay;
  const X = (g) => (g - t0) / Math.max(1, t1 - t0) * (pw - 5), Y = (v) => H - 4 - (f(v) - lo) / (hi - lo) * (H - 8), g = o.log ? Math.exp : (v) => v;
  const yol = (v) => { let d = '', ac = false; v.forEach((q, i) => { if (q === null || !isFinite(q)) { ac = false; return; } d += `${ac ? 'L' : 'M'}${X(o.t[i]).toFixed(1)},${Y(q).toFixed(1)}`; ac = true; }); return d; };
  const bant = (o.bant || []).map(([p, q]) => [Math.max(p, t0), Math.min(q, t1)]).filter(([p, q]) => q >= p).map(([p, q]) => { const x = X(p).toFixed(1), w = Math.max(1.2, X(q) - X(p)).toFixed(1); return `<rect x="${x}" y="0" width="${w}" height="${H}" class="gr-bz"/><rect x="${x}" y="${H - 3}" width="${w}" height="3" class="gr-bt"/>`; }).join('');
  const tik = grAdimlar(g(lo), g(hi), 4, o.log).map((v) => `<line x1="0" x2="${pw}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:${o.sifir === v ? 'var(--mut)' : 'var(--line)'}"/><text x="${pw + 5}" y="${(Y(v) + 4).toFixed(1)}" class="eks">${o.y(v)}</text>`).join('');
  const ex = o.x.map(([q, y]) => { const x = X(q); return x < -1 || x > pw - 8 ? '' : `<text x="${Math.max(0, x).toFixed(1)}" y="${H + 15}" class="eks" text-anchor="${x < 16 ? 'start' : 'middle'}">${y}</text>`; }).join('');
  const cz = o.S.slice().reverse().map((s) => `<path d="${yol(s.v)}" fill="none" style="stroke:${s.renk}" stroke-width="${s.w || 2}" stroke-linejoin="round" stroke-linecap="round"${s.kes ? ' stroke-dasharray="4 4"' : ''}/>`).join('');
  const nk = (o.nokta || []).map((q) => { const x = X(o.t[q.i]), y = Y(q.v); return `<path d="M${x.toFixed(1)} ${(y + (q.al ? 6 : -6)).toFixed(1)}l-5 ${q.al ? 9 : -9}h10z" style="fill:var(${q.al ? '--up' : '--dn'})"/>`; }).join('');
  const s0 = o.S[0].v, son = s0[n - 1]; GR[id] = { o, X, Y, n, W, pw, t0, t1, i: n - 1 };
  let fn = '', yn = '', ol = '';
  if (fan) { // yelpaze: bugünden açılan beklenen aralık; dikey çizgiler hesaplanan günler
    const L = [{ g: tb, lo: son, hi: son }].concat(fan), p = (k) => L.map((q) => `${X(q.g).toFixed(1)},${Y(q[k]).toFixed(1)}`);
    fn = `<rect x="${X(tb).toFixed(1)}" y="0" width="${(X(t1) - X(tb)).toFixed(1)}" height="${H}" class="gr-ys"/><polygon points="${p('lo').join(' ')} ${p('hi').reverse().join(' ')}" class="gr-yf" style="fill:${o.S[0].renk}"/>${['lo', 'hi'].map((k) => `<polyline points="${p(k).join(' ')}" class="gr-yk" style="stroke:${o.S[0].renk}"/>`).join('')}${fan.filter((q) => q.ad).map((q) => `<line x1="${X(q.g).toFixed(1)}" x2="${X(q.g).toFixed(1)}" y1="${Y(q.hi).toFixed(1)}" y2="${Y(q.lo).toFixed(1)}" class="gr-yd" style="stroke:${o.S[0].renk}"/>`).join('')}`;
  }
  if (o.yan) { const v = o.yan.v.filter((q) => q !== null), l = Math.min(...v), h = Math.max(...v), Y2 = (q) => H - 10 - (q - l) / (h - l || 1) * (H - 20); let d = '', ac = false; o.yan.v.forEach((q, i) => { if (q === null) { ac = false; return; } d += `${ac ? 'L' : 'M'}${X(o.t[i]).toFixed(1)},${Y2(q).toFixed(1)}`; ac = true; }); yn = `<path d="${d}" class="gr-yan"/>`; }
  if (o.olay) ol = o.olay.map((q) => `<circle class="ol-n" cx="${X(o.t[q.i]).toFixed(1)}" cy="${Y(s0[q.i]).toFixed(1)}" r="4.2"/>`).join('');
  return `<div class="gr-oku${o.iki ? ' iki' : ''}" id="gro_${id}">${o.oku(n - 1)}</div><svg class="gr-svg" data-gr="${id}" viewBox="0 0 ${W} ${H + 19}" width="100%" role="img" aria-label="${o.etiket}">${bant}${tik}${fn}${yn}${cz}${nk}${ol}${ex}<line class="gr-im" y1="0" y2="${H}" x1="0" x2="0" style="display:none"/><circle class="gr-nk" cx="${X(tb).toFixed(1)}" cy="${Y(son).toFixed(1)}" r="4.5" style="fill:${o.S[0].renk}"/></svg>`;
}
const GR_BEKLE = 7000, GR_SAAT = {};
function grSec(id, i) { // seçilen gün: çizgi, nokta ve üstteki yazı
  const g = GR[id], s = document.querySelector(`.gr-svg[data-gr="${id}"]`), y = document.getElementById('gro_' + id); if (!g || !s || !y) return;
  const son = i === null || i >= g.n - 1, k = son ? g.n - 1 : i, v = g.o.S[0].v[k]; g.i = k; if (v === null || !isFinite(v)) return;
  const x = g.X(g.o.t[k]).toFixed(1), l = s.querySelector('.gr-im'), c = s.querySelector('.gr-nk'); l.style.display = son ? 'none' : ''; l.setAttribute('x1', x); l.setAttribute('x2', x); c.setAttribute('cx', x); c.setAttribute('cy', g.Y(v).toFixed(1));
  y.innerHTML = g.o.oku(k); clearTimeout(GR_SAAT[id]); if (!son) GR_SAAT[id] = setTimeout(() => grSec(id, null), GR_BEKLE); // bir süre dokunulmazsa bugüne döner
}
function grSecY(id, q) { // yelpazede bir gün: o güne kadar beklenen aralık
  const g = GR[id], s = document.querySelector(`.gr-svg[data-gr="${id}"]`), y = document.getElementById('gro_' + id); if (!g || !s || !y) return; const x = g.X(q).toFixed(1), l = s.querySelector('.gr-im'); l.style.display = ''; l.setAttribute('x1', x); l.setAttribute('x2', x);
  y.innerHTML = g.o.okuY(q); clearTimeout(GR_SAAT[id]); GR_SAAT[id] = setTimeout(() => grSec(id, null), GR_BEKLE);
}
function grGez(e) {
  const s = e.target.closest && e.target.closest('.gr-svg'), g = s && GR[s.dataset.gr]; if (!g) return;
  if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons && !e.pressure) return;
  const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * g.W, q = g.t0 + Math.max(0, Math.min(1, x / (g.pw - 5))) * (g.t1 - g.t0), T = g.o.t; let a = 0, b = g.n - 1;
  if (g.o.yelpaze && q > T[g.n - 1] + 1) return grSecY(s.dataset.gr, q);
  while (b - a > 1) { const m = (a + b) >> 1; if (T[m] < q) a = m; else b = m; } grSec(s.dataset.gr, q - T[a] < T[b] - q ? a : b);
}
document.addEventListener('pointerdown', grGez); document.addEventListener('pointermove', grGez);

/* ---------- BIST100 ve gram altın: 1, 3, 10 yıl ---------- */
const GR_SURE = [[1, '1 yıl'], [3, '3 yıl'], [10, '10 yıl']];
function grDizi(tip, yil) { // { t:[gün], v, o }
  const q = GRF && GRF[tip];
  if (q) {
    const k = yil === 1 ? q.g : q.h; let g = grGun(k.d0); const t = k.a.map((x) => (g += x)), bas = yil === 3 ? t[t.length - 1] - 1096 : -1e9, i = Math.max(0, t.findIndex((x) => x >= bas));
    return { t: t.slice(i), v: k.v.slice(i), o: k.o.slice(i) };
  }
  const c = tip === 'xu' ? D.market.chart : D.gold && D.gold.chart; if (yil !== 1 || !c) return null; const v = tip === 'xu' ? c.xu : c.gram; if (!v || v.length < 2) return null; // yedek: data.json'daki haftalık seri
  const g0 = grGun(c.from), g1 = Math.min(grGun(c.to), grGun(D.dataDate)); return { t: v.map((_, i) => (i === v.length - 1 ? g1 : g0 + i * 7)), v, o: c.sma };
}
function grXEtiket(t, yil) {
  const o = [], a = grIso(t[0]), b = grIso(t[t.length - 1]); let y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7));
  if (yil === 1) for (let i = 0; i < 16; i++) { m++; if (m > 12) { m = 1; y++; } if (i % 3 === 1) o.push([grGun(`${y}-${String(m).padStart(2, '0')}-01`), `${AY3[m - 1]}${m === 1 || !o.length ? ` ${y}` : ''}`]); }
  else for (y++; y <= Number(b.slice(0, 4)); y += yil === 10 ? 2 : 1) o.push([grGun(`${y}-01-01`), String(y)]);
  return o;
}
function grUzun(tip) {
  const xu = tip === 'xu', sure = GRF ? Number(store.get('grSure_' + tip, 1)) || 1 : 1, q = grDizi(tip, sure); if (!q) return '';
  const bin = (v) => (v >= 1000 ? `${virgul(v / 1000, 1)} bin` : nf(0).format(v)), renk = xu ? 'var(--txt)' : 'var(--gold)';
  const Yn = typeof ynHaz === 'function' ? ynHaz(tip, q.t) : null, N = typeof olNokta === 'function' ? olNokta(q, xu ? 'b' : 'a') : [], fan = sure === 1 ? grYelpaze(tip, q) : null;
  const oku = (i) => { const v = q.v[i], o = q.o[i], f = o ? (v / o - 1) * 100 : null; return `<span>${grTarih(grIso(q.t[i]))}</span><b>${num(v)}</b><span>${f === null ? '' : `ortalamanın %${nf(0).format(Math.abs(f))} ${f >= 0 ? 'üstünde' : 'altında'}`}</span>${Yn ? `<em class="yn-o">${Yn.ad} ${Yn.v[i] === null ? '–' : Yn.y(Yn.v[i])}</em>` : ''}`; };
  const seg = GRF ? `<div class="seg gr-seg">${GR_SURE.map(([y, ad]) => `<button class="${y === sure ? 'on' : ''}" aria-pressed="${y === sure}" data-act="grSure" data-tip="${tip}" data-v="${y}">${ad}</button>`).join('')}</div>` : '';
  return `${seg}${grCiz(tip, { t: q.t, S: [{ v: q.v, renk, w: sure === 10 ? 1.8 : 2.1 }, { v: q.o, renk: 'var(--mut)', w: 1.6, kes: true }], bant: xu && GRF ? GRF.acik.map(([a, b]) => [grGun(a), grGun(b)]) : null, log: sure === 10, y: bin, x: grXEtiket(fan ? q.t.concat(fan.L[fan.L.length - 1].g) : q.t, sure), oku, yelpaze: fan && fan.L, okuY: fan && fan.oku, yan: Yn, olay: N, iki: !!Yn, etiket: `${xu ? 'BIST100' : 'Gram altın'} ve 200 günlük ortalaması, son ${sure} yıl${fan ? ', ucunda beklenen aralık' : ''}` })}
    <div class="leje gr-lej"><span><i style="border-color:${renk}"></i>${xu ? 'BIST100' : 'Gram altın'}</span><span><i class="kes"></i>200 günlük ortalama</span>${xu && GRF ? '<span><i class="gr-lb"></i>Alıma açık</span>' : ''}${Yn ? `<span><i class="yn-c"></i>${Yn.ad}, kendi ölçeğinde</span>` : ''}</div>
    ${fan ? `<button class="gr-yl" ${kt('gry_' + tip, 'Ucundaki yelpaze ne?', fan.ic)}><i style="background:${renk}"></i><span>Yelpaze: ${fan.ad}. ${fan.soz}</span>${fan.im}</button>` : ''}${typeof olSatir === 'function' ? olSatir(tip, N) : ''}${typeof ynSecici === 'function' && GRF ? ynSecici(tip, Yn) : ''}`;
}
function grYelpaze(tip, q) { // nabızdaki aralıkların çizimi; aradaki günler karekökle doldurulur (oynama zamanla böyle büyür)
  const O = nbOn()[tip === 'xu' ? 'borsa' : 'altin'], ar = O && O.ar && (tip === 'xu' ? O.ar : [O.ar]), n = q.t.length - 1; if (!ar || !ar.length || Math.abs(grGun(nbOn().at) - q.t[n]) > 6) return null;
  const p = q.v[n], H = [30, 91].slice(0, ar.length), ad = ['1 ay sonra', '3 ay sonra'], lg = (v) => Math.log(v / p), L = [];
  const ara = (d) => { const j = H.findIndex((h) => d <= h), k = j < 0 ? H.length - 1 : j, u = [0, 1].map((z) => { const b = lg(ar[k][z]), a = k ? lg(ar[k - 1][z]) : 0, h0 = k ? H[k - 1] : 0; return p * Math.exp(a + (b - a) * (Math.sqrt(Math.min(d, H[k])) - Math.sqrt(h0)) / (Math.sqrt(H[k]) - Math.sqrt(h0))); }); return u; };
  for (let d = 3; d <= H[H.length - 1]; d += d < 30 ? 3 : 6) { const [lo, hi] = ara(d); L.push({ g: q.t[n] + d, lo, hi }); }
  H.forEach((d, i) => { const [lo, hi] = ar[i], j = L.findIndex((x) => x.g >= q.t[n] + d), y = { g: q.t[n] + d, lo, hi, ad: ad[i] }; if (j >= 0 && L[j].g === y.g) L[j] = y; else L.splice(j < 0 ? L.length : j, 0, y); });
  const G = gvBlok(tip === 'xu' ? ['b1', 'b3'] : ['a1'], ad), yuv = (v) => num(Math.round(v / 10) * 10);
  const gy = (gvAl(tip === 'xu' ? 'b1' : 'a1') || {}).y, on = gy && gy[1] ? Math.round(gy[0] / gy[1] * 10) : 8;
  return { L, im: G.im, soz: on >= 8 ? "10 seferin 8'i bu aralıkta kaldı." : `Uzun dönemde 10 seferin 8'i, son iki yılda ${on} tanesi bu aralıkta kaldı.`, ad: ar.length > 1 ? 'önümüzdeki 3 ay' : 'önümüzdeki 1 ay', oku: (g) => { const d = Math.max(1, Math.round(g - q.t[n])), [lo, hi] = ara(d); return `<span>${grTarih(grIso(q.t[n] + d))}</span><b>${yuv(lo)} – ${yuv(hi)}</b><span>beklenen aralık</span>`; },
    ic: `<p>Bugünkü dalgalanma sürerse fiyatın kalması beklenen yer. Yön söylemez: orta çizgi yok, çünkü nereye gideceğini bilen bir hesap bulamadım.</p>${ar.map(([lo, hi], i) => bks(ad[i], `${yuv(lo)} – ${yuv(hi)}`, '', `${nbIsaretli((lo / p - 1) * 100)} ile ${nbIsaretli((hi / p - 1) * 100)} arası`)).join('')}${tip === 'xu' ? '' : '<div class="yol-k">3 aylık aralık altında yeterince tutmadı, bu yüzden yelpaze 1 ayda bitiyor.</div>'}${G.ic}` };
}

/* ---------- bu düşüş öncekilere benziyor mu? ---------- */
const grOrt = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const grAra = (c, g) => { const x = g / c.gun * (c.v.length - 1), i = Math.min(c.v.length - 2, Math.floor(x)); return c.v[i] + (c.v[i + 1] - c.v[i]) * (x - i); }; // g'inci takvim günündeki değer
function grAdlar(L, pw, H) { // çizgilerin sonuna ad: [{ x, y, t, c }]; üst üste binmeyen ilk yer seçilir, yer yoksa ad yazılmaz
  const K = []; return L.map(({ x, y, t, c = '', sag }) => {
    const w = t.length * 6.1 + 4; for (const [dx, dy, an] of (sag ? [[9, 4, 'start'], [9, 15, 'start'], [9, -8, 'start']] : []).concat([[-2, -7, 'end'], [7, 4, 'start'], [-2, 16, 'end'], [-9, 4, 'end'], [-34, -8, 'end'], [-34, 17, 'end']])) {
      const x0 = x + dx, a = an === 'end' ? x0 - w : x0, b = a + w, u = y + dy - 10, d = y + dy + 2; if (a < 0 || b > pw + 1 || u < 0 || d > H) continue;
      if (K.some((k) => a < k[1] && b > k[0] && u < k[3] && d > k[2])) continue; K.push([a, b, u, d]); return `<text x="${x0.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${an}" class="eks gr-ad ${c}">${t}</text>`;
    } return '';
  }).join('');
}
function grDusSvg(tip) {
  const d = GRF && GRF.dus, E = d && d[tip], N = d && d[tip + 'Simdi']; if (!E || E.length < 3) return ''; const altin = tip === 'altin';
  const W = 326, SAG = 40, H = 178, pw = W - SAG, mx = Math.max(...E.map((e) => e.gun), N ? N.gun : 0), hep = E.concat(N || []).flatMap((e) => e.v), lo = Math.min(...hep) - 1.5, hi = Math.max(...hep) + 1.5;
  const X = (g) => g / mx * (pw - 6), Y = (v) => (hi - v) / (hi - lo) * H, yol = (e) => e.v.map((v, i) => `${X(i / (e.v.length - 1) * e.gun).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const tik = grAdimlar(lo, hi, 4).map((v) => `<line x1="0" x2="${pw}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:${v === 0 ? 'var(--mut)' : 'var(--line)'}"/><text x="${pw + 5}" y="${(Y(v) + 4).toFixed(1)}" class="eks">${v === 0 ? '0' : grP(v)}</text>`).join('');
  const ay = mx / 30.44, ad = ay > 7 ? 3 : ay > 4 ? 2 : 1; let ex = '<text x="0" y="' + (H + 15) + '" class="eks">ilk gün</text>'; for (let k = ad; k <= ay + 0.05; k += ad) ex += `<text x="${Math.min(pw - 4, X(k * 30.44)).toFixed(1)}" y="${H + 15}" class="eks" text-anchor="${X(k * 30.44) > pw - 24 ? 'end' : 'middle'}">${k}. ay</text>`;
  const gri = E.map((e) => `<polyline points="${yol(e)}" class="gr-e"/>${altin ? '' : `<circle cx="${X(e.gun).toFixed(1)}" cy="${Y(e.v[e.v.length - 1]).toFixed(1)}" r="2.6" style="fill:var(--up)"/>`}`).join('');
  const nx = N && X(N.gun), ny = N && Y(N.v[N.v.length - 1]), simdi = N ? `<polyline points="${yol(N)}" fill="none" style="stroke:var(--amber)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="5" style="fill:var(--amber);stroke:var(--surf)" stroke-width="2"/>` : '';
  const yil = (e) => e.s.slice(0, 4), adi = (e) => (E.filter((x) => yil(x) === yil(e)).length > 1 ? `${AY3[Number(e.s.slice(5, 7)) - 1]} ` : '') + yil(e); // aynı yılda iki dönem varsa ayı da yazılır
  const ucu = (e) => ({ x: X(e.gun), y: Y(e.v[e.v.length - 1]), t: adi(e) }), adlar = grAdlar((N ? [{ x: nx, y: ny, t: 'şimdi', c: 'am', sag: 1 }] : []).concat((altin ? E.slice().sort((a, b) => b.v[b.v.length - 1] - a.v[a.v.length - 1]) : E.slice().sort((a, b) => b.gun - a.gun).slice(0, 4)).map(ucu)), pw, H); // altında hepsi, borsada en uzun dördü
  const oku = (g) => { // parmağın altındaki gün
    const L = E.filter((e) => e.gun >= g), y = `${virgul(g / 30.44, 1)}. ay`; if (g === null || (N && Math.abs(g - N.gun) < 1)) return bas;
    const o = grOrt(L.map((e) => grAra(e, g))); return `<span>${y}</span>${N && g <= N.gun ? `<b class="am">${grP(grAra(N, g))}</b>` : ''}<span>${altin ? `geçmişte ortancası ${grNw(grP(o))}` : L.length ? `geçmişte ${L.length} dönem sürüyordu${L.length > 1 ? `, ortancası ${grNw(grP(o))}` : ''}` : 'geçmişte bu kadar uzun süren olmadı'}</span>`;
  };
  const bas = N ? `<span>Şimdi, ${virgul(N.gun / 30.44, 1)}. ay</span><b class="am">${grP(N.v[N.v.length - 1])}</b><span>ilk günden beri</span>` : `<span>${E.length} geçmiş dönem</span>`;
  GR['dus_' + tip] = { dus: true, oku, mx, pw, W, X };
  return `<div class="gr-oku iki" id="gro_dus_${tip}">${bas}</div><svg class="gr-svg" data-gr2="dus_${tip}" viewBox="0 0 ${W} ${H + 19}" width="100%" role="img" aria-label="${altin ? 'Altının benzer düşüşlerden sonraki 12 ayı' : 'Borsanın zayıf dönemleri üst üste'}">${tik}${gri}${simdi}${adlar}${ex}<line class="gr-im" y1="0" y2="${H}" x1="0" x2="0" style="display:none"/></svg>`;
}
function grGez2(e) {
  const s = e.target.closest && e.target.closest('.gr-svg[data-gr2]'), g = s && GR[s.dataset.gr2]; if (!g) return; if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons && !e.pressure) return;
  const r = s.getBoundingClientRect(), q = Math.max(0.01, Math.min(1, (e.clientX - r.left) / r.width * g.W / (g.pw - 6))) * g.mx, l = s.querySelector('.gr-im'), x = g.X(q).toFixed(1); l.style.display = ''; l.setAttribute('x1', x); l.setAttribute('x2', x);
  const id = s.dataset.gr2, y = document.getElementById('gro_' + id); y.innerHTML = g.oku(q); clearTimeout(GR_SAAT[id]);
  GR_SAAT[id] = setTimeout(() => { l.style.display = 'none'; if (y.isConnected) y.innerHTML = g.oku(null); }, GR_BEKLE);
}
document.addEventListener('pointerdown', grGez2); document.addEventListener('pointermove', grGez2);
const grTane = (n, t) => (n === 0 ? 'hiçbiri' : n === t ? 'hepsi' : `${n} tanesi`);
function grDusSoz(tip) {
  const d = GRF.dus, E = d[tip], N = d[tip + 'Simdi']; if (!N) return ''; const min = (e) => Math.min(...e.v), n = E.length;
  if (tip === 'altin') { const S = E.map((e) => e.v[e.v.length - 1]), a = S.filter((x) => x > 0).length; return `${n} dönemden 12 ay sonra ons ${grTane(a, n) === 'hepsi' ? 'hepsinde yükselmişti' : `${a} tanesinde yükselmişti`}: ${grP(Math.min(...S))} ile ${grP(Math.max(...S))} arası. Ama bunlar aslında 2 ayrı hikâye, örnek çok az.`; }
  const der = E.filter((e) => min(e) < min(N)).length, uz = E.filter((e) => e.gun > N.gun).length;
  return `En dipte ${grP(min(N))} gördük. Geçmiş ${n} dönemin ${grTane(der, n)} daha derine indi, ${grTane(uz, n)} daha uzun sürdü.`;
}
function grDusKart(tip) { // ayrı kart: yalnız böyle bir dönem sürerken
  const d = GRF && GRF.dus; if (!d || !d[tip + 'Simdi'] || (tip === 'borsa' && D.market.ok) || (tip === 'altin' && !(D.donem && D.donem.altin && D.donem.altin.now && D.donem.altin.now.active))) return ''; const g = grDusSvg(tip); if (!g) return '';
  const nas = tip === 'borsa' ? '<p>Sarı çizgi şimdiki zayıf dönem. Gri çizgiler 2010’dan beri BIST100’ün 200 günlük ortalamasının altında kaldığı dönemler; hepsi ilk günlerinden başlatıldı. Yeşil nokta, borsanın yeniden güçlendiği gün. En uzun dördünün başladığı yıl yanında yazar.</p><p>Parmağını gezdir: o ayda geçmişte kaç dönemin hâlâ sürdüğünü görürsün.</p><p>Geçmişe benzemesi aynı biteceği anlamına gelmez.</p>'
    : '<p>Sarı çizgi şimdiki dönem. Gri çizgiler, ons altının 5 yıllık zirvesinden en az %25 düştüğü eski dönemlerin ilk gününden sonraki 12 ay; ucunda başladığı tarih yazar. Dolar olarak; gram altında dolar/TL de etkilidir.</p><p>Geçmişe benzemesi aynı biteceği anlamına gelmez.</p>';
  return `<div class="card">${kb(tip === 'borsa' ? 'Bu düşüş öncekilere benziyor mu?' : 'Altın böyle düşünce ne yaptı?', { i: bi('grdus_' + tip, 'Grafik nasıl okunur?', nas) })}${g}<p class="og-p" style="margin-top:12px">${grDusSoz(tip)}</p>${typeof dnSure === 'function' ? dnSure(tip) : ''}</div>`;
}

/* ---------- portföyün büyük grafiği ---------- */
function grPfSeri(p) {
  const ilk = p.flows.length ? p.flows.map((x) => x.date).sort()[0] : '', g = Object.keys(p.snaps).sort().filter((d) => d >= ilk); if (g.length < 5) return null;
  const A = [0], B = [0]; let idx = 1; for (let i = 1; i < g.length; i++) { const a = p.snaps[g[i - 1]], b = p.snaps[g[i]]; if (a.v) idx *= (b.v - (b.f - a.f)) / a.v; A.push((idx - 1) * 100); B.push(ppfDonem(g[0], g[i])); }
  return { g, A, B };
}
function grPortfoy() {
  const p = pfOku(), q = grPfSeri(p); if (!q) return '<h3>Portföyün</h3><p class="og-p">Grafik için en az 5 günlük kayıt gerekiyor. Uygulamayı açtıkça dolacak.</p>'; const { g, A, B } = q, n = g.length, T = {};
  p.trades.filter((t) => t.side !== 'TRANSFER' && t.date >= g[0]).forEach((t) => { const i = g.findIndex((d) => d >= t.date), k = i < 0 ? n - 1 : i; (T[k] = T[k] || []).push(t); });
  const nokta = Object.keys(T).flatMap((k) => [true, false].filter((al) => T[k].some((t) => (t.side === 'AL') === al)).map((al) => ({ i: Number(k), v: A[k], al })));
  const is = (i) => (T[i] ? ['AL', 'SAT'].map((s) => { const L = [...new Set(T[i].filter((t) => t.side === s).map((t) => t.code))]; return L.length ? `<em class="${s === 'AL' ? 'up' : 'dn'}">${s === 'AL' ? 'Aldın' : 'Sattın'}: ${L.slice(0, 4).join(', ')}${L.length > 4 ? ` ve ${L.length - 4} hisse` : ''}</em>` : ''; }).join('') : '');
  const oku = (i) => `<span>${grTarih(g[i])}</span><b>${num(p.snaps[g[i]].v)} TL</b><span>Sen <strong class="${kzSinif(A[i])}">${grP(A[i], 1)}</strong>, PPF ${grP(B[i], 1)}</span>${is(i)}`;
  const t = g.map(grGun), gun = t[n - 1] - t[0], x = []; let [y, m] = g[0].split('-').map(Number); for (let i = 0; i < 400; i++) { m++; if (m > 12) { m = 1; y++; } const q_ = grGun(`${y}-${String(m).padStart(2, '0')}-01`); if (q_ > t[n - 1]) break; x.push([q_, `${AY3[m - 1]}${m === 1 ? ` ${y}` : ''}`]); }
  const at = Math.max(1, Math.ceil(x.length / 5));
  return `<h3>Portföyün</h3>${grCiz('pf', { t, S: [{ v: A, renk: 'var(--txt)', w: 2.3 }, { v: B, renk: 'var(--mut)', w: 1.7, kes: true }], nokta, iki: true, H: 220, sifir: 0, y: (v) => (v === 0 ? '0' : grP(v, Math.abs(v) < 5 && v % 1 ? 1 : 0)), x: [[t[0], kisaTarih(g[0])]].concat(x.filter(([q_], i) => i % at === 0 && q_ - t[0] > gun * 0.2)), oku, etiket: `Son ${gun} gün portföy ve PPF, alış satışlarla` })}
    <div class="leje gr-lej"><span><i style="border-color:var(--txt)"></i>Sen</span><span><i class="kes"></i>PPF</span><span><i class="gr-u al"></i>Aldın</span><span><i class="gr-u"></i>Sattın</span></div>
    <p class="note">Parmağını gezdir: o günün değeri ve işlemlerin üstte yazar. Para ekleyip çekmen getiriden ayrılır.</p>`;
}

/* ---------- kârım nereden geldi? ---------- */
function grKar(p, V) { // koyduğun para + hisseler + temettü − masraf + fonlar = bugün (fonlar kalan olarak bulunur, toplam hep tutar)
  const H = {}, e = (k) => (H[k] = H[k] || { kz: 0, tem: 0, fee: 0 }); let bilinmez = false;
  for (const h of V.hisseler) { if (h.eksik) { bilinmez = true; continue; } const x = e(h.code); x.kz += h.kz; x.tem += h.tem || 0; }
  for (const t of p.trades) { if (t.side === 'TRANSFER') continue; const x = e(t.code); x.fee += t.fee || 0; if (t.side === 'SAT') { x.kz += t.pl || 0; x.tem += t.tem || 0; } }
  const L = Object.entries(H).map(([k, x]) => ({ k, net: x.kz - x.tem + x.fee })).filter((x) => Math.abs(x.net) >= 0.5).sort((a, b) => b.net - a.net), top = (f) => L.filter(f).reduce((a, x) => a + x.net, 0);
  const koy = p.flows.reduce((a, x) => a + x.amount, 0), art = top((x) => x.net > 0), eks = top((x) => x.net < 0), tem = Object.values(H).reduce((a, x) => a + x.tem, 0), fee = Object.values(H).reduce((a, x) => a + x.fee, 0);
  return { koy, art, eks, tem, fee, fon: V.toplam - koy - art - eks - tem + fee, son: V.toplam, L, bilinmez };
}
function grKarKart(p, V) {
  if (!p.flows.length || V.toplam <= 0) return ''; const q = grKar(p, V); if (q.bilinmez || q.koy <= 0) return '';
  const altin = p.cash.gold.units > 0 || p.cash.gold.tl > 0 || p.trades.some((t) => t.side === 'TRANSFER'), kisa = (x) => (Math.abs(x) >= 1e6 ? `${virgul(x / 1e6, 2)} mn` : num(x));
  const dokum = (f, ad) => { const L = q.L.filter(f); return `${(f({ net: 1 }) ? L : L.slice().reverse()).slice(0, 12).map((x) => bks(x.k, kzTl(x.net), kzSinif(x.net))).join('')}<p class="note">${ad} Elindekiler ve sattıkların birlikte; masraf ve temettü ayrı satırda.</p>`; };
  const R = [['Koyduğun para', q.koy, null, 'gk_koy', () => `${p.flows.slice(-8).reverse().map((x) => bks(kisaTarih(x.date) + ' ' + x.date.slice(0, 4), `${x.amount >= 0 ? '+' : '−'}${tl(Math.abs(x.amount))}`)).join('')}<p class="note">Eklediğin eksi çektiğin para.</p>`],
    ['Kazanan hisseler', q.art, 1, 'gk_art', () => dokum((x) => x.net > 0, 'En çok kazandıran üstte.')], ['Kaybeden hisseler', q.eks, 1, 'gk_eks', () => dokum((x) => x.net < 0, 'En çok kaybettiren üstte.')],
    [altin ? 'PPF ve altın' : 'PPF', q.fon, 1, 'gk_fon', () => `<p>Hisseye yatmayan paranın kazancı. Bugünkü toplamdan öbür satırlar çıkarılarak bulunur; bakiyeyi elle düzelttiysen fark buraya yazılır.</p>`], ['Temettü', q.tem, 1, 'gk_tem', () => '<p>Hesabına geçti diye girdiğin temettülerin toplamı.</p>'],
    ['Masraf', -q.fee, 1, 'gk_fee', () => `<p>Kaydettiğin alış ve satışların toplam komisyonu. Oranı Ayarlar’dan değiştirebilirsin.</p>`], ['Bugün', q.son, null, 'gk_son', () => `${bks('Hisseler', tl(V.hisse))}${bks('PPF', tl(V.ppf))}${V.altin > 0.5 ? bks('Altın', tl(V.altin)) : ''}`]].filter((r) => r[2] === null || Math.abs(r[1]) >= 0.5);
  const D2 = R.filter((r) => r[2] !== null).map((r) => r[1]), lo = Math.min(0, ...D2), hi = Math.max(0, ...D2), k = (v) => (v - lo) / (hi - lo || 1) * 100, kar = q.son - q.koy; // çubuk yalnız artı ve eksilerde, sıfırdan başlar
  const his = q.art + q.eks + q.tem - q.fee, var_ = q.L.length || q.fee, soz = Math.abs(kar) < 0.5 ? 'Paran koyduğun kadar.' : `Koyduğun para <b class="${kzSinif(kar)}">${kzTl(kar)}</b> değişti${var_ ? `: hisselerden ${kzTl(his)}, ${altin ? 'fonlardan' : 'PPF’den'} ${kzTl(q.fon)}` : ''}.`;
  return `<div class="card">${kb('Kârım nereden geldi?', { i: bi('grkar', 'Nasıl okunur?', '<p>Koyduğun paradan başlar, her satır bir sonrakini ekler ya da götürür, sonunda bugünkü toplam çıkar.</p><p>Çubuklar yalnız artıları ve eksileri karşılaştırır, sıfırdan başlar. Satıra dokun: hangi hisselerden geldiğini gör.</p>') })}<p class="og-p" style="margin:-2px 0 6px">${soz}</p>
    ${R.map(([ad, x, y, id, ic]) => { const s = k(Math.min(0, x)), w = Math.abs(k(x) - k(0)); return `<button class="gr-k${y === null ? ' ana' : ''}" ${kt(id, ad, ic)}><span>${ad}</span>${y === null ? '' : `<i><u style="left:${s.toFixed(1)}%;width:${Math.max(1, w).toFixed(1)}%;background:var(${x > 0 ? '--up' : '--dn'})"></u></i>`}<b class="${y === null ? '' : kzSinif(x)}">${y === null ? kisa(x) : `${x > 0 ? '+' : '−'}${kisa(Math.abs(x))}`}</b></button>`; }).join('')}</div>`;
}

/* ---------- hangi sektör yükseliyor? ---------- */
const GR_SEK = { F: ['Banka, finans', 'Banka, sigorta, holding ve yatırım'], I: ['Sanayi, ulaşım', 'Savunma, hava yolu, inşaat, holding ve makine'], B: ['Demir, kimya', 'Demir çelik, çimento, kimya'], G: ['Gıda', 'Gıda, içecek ve market'], O: ['Otomotiv', 'Otomotiv, beyaz eşya, tekstil'], E: ['Emlak', 'Gayrimenkul ortaklıkları'],
  U: ['Elektrik', 'Elektrik, gaz ve yenilenebilir enerji'], T: ['Teknoloji', 'Yazılım ve donanım'], P: ['Petrol', 'Petrol ve akaryakıt'], C: ['Telekom', 'Telefon, internet ve medya'], S: ['Sağlık', 'Hastane ve ilaç'] };
const GR_DON = { h: ['1 hafta', 4, 'Son 1 haftada'], a: ['1 ay', 9, 'Son 1 ayda'], y: ['1 yıl', 40, 'Son 1 yılda'] };
let GR_H = store.get('grHarita', 'a'); if (!GR_DON[GR_H]) GR_H = 'a';
function grKutular(L, w, h) { // alanı değere göre bölen yerleşim (kareye yakın kutular)
  const o = [], top = L.reduce((a, x) => a + x[1], 0); let q = L.map(([k, a]) => [k, a * w * h / top]), x = 0, y = 0;
  while (q.length) {
    const kis = Math.min(w, h), en = (r) => { const t = r.reduce((a, z) => a + z[1], 0); return Math.max(...r.map(([, a]) => Math.max(kis * kis * a / (t * t), t * t / (kis * kis * a)))); };
    let n = 1; while (n < q.length && en(q.slice(0, n + 1)) <= en(q.slice(0, n))) n++;
    const r = q.slice(0, n), t = r.reduce((a, z) => a + z[1], 0), e = t / kis; let s = 0;
    for (const [k, a] of r) { const u = a / e; o.push(w <= h ? [k, x + s, y, u, e] : [k, x, y + s, e, u]); s += u; }
    if (w <= h) { y += e; h -= e; } else { x += e; w -= e; } q = q.slice(n);
  }
  return o;
}
function grHaritaKart() {
  const M = D.harita && Array.isArray(D.harita.s) ? D.harita.s.filter((x) => GR_SEK[x.k] && x.mc > 0 && typeof x[GR_H] === 'number') : []; if (M.length < 6) return '';
  const [ad, olc, bas] = GR_DON[GR_H], top = M.reduce((a, x) => a + x.mc, 0), W = Math.min(520, window.innerWidth || 390) - 70, H = W < 290 ? 340 : 316, by = Object.fromEntries(M.map((x) => [x.k, x])), elde = pfOku().holdings.map((x) => x.code);
  const renk = (r) => { const a = 0.16 + 0.84 * Math.min(1, Math.abs(r) / olc), c = r >= 0 ? [36, 118, 73] : [158, 66, 58], z = [40, 43, 48]; return `rgb(${z.map((q, i) => Math.round(q + (c[i] - q) * a)).join(',')})`; };
  const L = M.map((x) => [x.k, Math.max(x.mc, top * 0.048)]).sort((a, b) => b[1] - a[1]), sir = M.slice().sort((a, b) => b[GR_H] - a[GR_H]), ark = M.filter((x) => x[GR_H] > 0).length;
  const ic = (x) => () => { const e = x[GR_H + 'e'] || [], d = x[GR_H + 'd'] || []; return `<div class="bk-v ${kzSinif(x[GR_H])}">${grP(x[GR_H], 1)} <small>${ad}</small></div><p style="margin:2px 0 8px">${GR_SEK[x.k][1]}. ${x.n} hissenin ${x[GR_H + 'u']} tanesi yükseldi.</p>${['h', 'a', 'y'].filter((k) => k !== GR_H && typeof x[k] === 'number').map((k) => bks(GR_DON[k][0], grP(x[k], 1), kzSinif(x[k]))).join('')}
    <div class="yol-k"><b>En çok artanlar</b></div>${e.map(([k, r]) => bks(k, grP(r, 1), kzSinif(r))).join('')}<div class="yol-k"><b>En çok düşenler</b></div>${d.map(([k, r]) => bks(k, grP(r, 1), kzSinif(r))).join('')}
    <p class="note">Sektörün en büyükleri: ${x.b.map(([k, y]) => `${k} %${y}`).join(', ')}. Büyük şirket sonucu daha çok etkiler.</p>`; };
  const kutu = grKutular(L, W, H).map(([k, x, y, w, h]) => { const q = by[k], r = q[GR_H], yz = grP(r, Math.abs(r) < 1 ? 1 : 0), sig = (w - 15) / (GR_SEK[k][0].length * 0.54), f1 = sig >= 13.5 ? 13.5 : 12, us = Math.min((w - 15) / (yz.length * 0.5), (h - 16) / 1.2 - f1), f2 = [21, 17, 15, 13.5].find((x) => x <= us) || 12; return `<button class="gr-h" style="left:${(x / W * 100).toFixed(2)}%;top:${y.toFixed(1)}px;width:calc(${(w / W * 100).toFixed(2)}% - 3px);height:${(h - 3).toFixed(1)}px;background:${renk(r)}" ${kt('grh_' + k, GR_SEK[k][0], ic(q))} aria-label="${GR_SEK[k][0]} ${grP(r, 1)}"><span style="font-size:${f1}px${sig < 11 ? ';letter-spacing:-.03em' : ''}">${GR_SEK[k][0]}</span><b style="font-size:${f2}px">${yz}</b></button>`; }).join('');
  const nas = '<p>Her kutu bir sektör. Kutu ne kadar büyükse sektörün piyasa değeri o kadar büyük; en küçükler okunabilsin diye biraz büyütüldü. Yeşil yükselen, kırmızı düşen; renk koyulaştıkça hareket büyür.</p><p>En değerli 300 hisse sayılır. Temettü ve bedelli sermaye artırımı hesaba katılmaz.</p><p>Yalnız bilgidir: sistem sektöre bakmaz. Sektöre göre seçmek testte kazandırmadı.</p>';
  return `<div class="card">${kb('Hangi sektör yükseliyor?', { i: bi('grharita', 'Harita nasıl okunur?', nas) })}<div class="seg gr-seg">${Object.entries(GR_DON).map(([k, [a]]) => `<button class="${k === GR_H ? 'on' : ''}" aria-pressed="${k === GR_H}" data-act="grHarita" data-v="${k}">${a}</button>`).join('')}</div>
    ${ucSatir(`${bas} ${M.length} sektörün ${grTane(ark, M.length)} yükseldi. En iyi ${GR_SEK[sir[0].k][0]}, en kötü ${GR_SEK[sir[sir.length - 1].k][0]}.`, SN && SN.genel ? SN.genel : '', `Hisse listen sektöre bakmadan kurulur, bu yüzden değişmez. ${D.market.ok ? 'Bu bölüm fikir verir, emir değil.' : 'Borsa zayıf olduğu için zaten yeni hisse almıyorsun.'}`)}<div class="gr-harita" style="height:${H}px">${kutu}</div>${sektorBeklenti()}</div>`;
}

/* ---------- nabız satırlarındaki küçük çizgi ---------- */
function grMini(a, renk = 'var(--sub)') {
  const v = (a || []).filter((x) => x !== null && isFinite(x)); if (v.length < 3) return ''; const lo = Math.min(...v), hi = Math.max(...v), W = 62, H = 24, X = (i) => i / (v.length - 1) * (W - 5) + 1, Y = (x) => H - 3 - (x - lo) / (hi - lo || 1) * (H - 6);
  return `<svg class="gr-mini" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${v.map((x, i) => `${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join(' ')}" fill="none" style="stroke:${renk}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(v.length - 1).toFixed(1)}" cy="${Y(v[v.length - 1]).toFixed(1)}" r="2.5" style="fill:var(--txt)"/></svg>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act^="gr"],[data-act="pfGrafik"]'); if (!b) return; const a = b.dataset.act;
  if (a === 'grSure') { store.set('grSure_' + b.dataset.tip, Number(b.dataset.v), true); window.BM_CIZ(); }
  else if (a === 'grHarita') { GR_H = b.dataset.v; store.set('grHarita', GR_H, true); window.BM_CIZ(); }
  else if (a === 'pfGrafik') pencereAc('pfgrafik', {});
});

/* ---------- Grafikler sekmesi: aynı anda tek kart ---------- */
let GR_BOL = store.get('grBol', 'xu');
function grBolum(k) { GR_BOL = k; store.set('grBol', k, true); }
function grSecili(L) { // L: [[anahtar, ad, çizen]]; boş çizilen kart seçeneklere girmez
  const V = L.map(([k, ad, f]) => [k, ad, f()]).filter((x) => x[2]); if (!V.length) return ''; const s = V.find((x) => x[0] === GR_BOL) || V[0];
  return (V.length > 1 ? `<div class="seg ky-seg2 gr-sec" data-bolum style="grid-template-columns:repeat(${V.length},minmax(0,1fr))" role="group" aria-label="Grafik">${V.map(([k, ad]) => `<button class="${k === s[0] ? 'on' : ''}" aria-pressed="${k === s[0]}" data-act="grBolum" data-v="${k}">${ad}</button>`).join('')}</div>` : '') + s[2];
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act="grBolum"]'); if (!b) return; if (b.classList.contains('on')) return basaDon(); grBolum(b.dataset.v); window.BM_CIZ(); window.scrollTo(0, 0); });
