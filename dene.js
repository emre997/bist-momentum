/* Kuralını dene: seçilen al ve sat şartlarını hissenin, BIST100'ün ya da altının gerçek geçmişinde çalıştırır. Yalnız hesap; ekranı arastir.js çizer.
   Fiyatlar seri/ klasöründen gelir (motor: arastir.py; düzeltilmiş kapanış, gün başına 5 harf). İşaret kapanışta oluşur, işlem ertesi kapanışta yapılır.
   Elde değilken para PPF'de (ons için ABD 13 haftalık bonosunda) durur. Vergi yok. Listeyi, kararı ve emirleri değiştirmez. */
'use strict';

/* ---------- seri dosyaları ---------- */
const KD_YER = (() => { const m = new Uint8Array(128); let k = 0; for (let i = 35; i < 127 && k < 90; i++) if (i !== 92) m[i] = k++; return m; })();
function kdOku(s, n) { const o = new Int32Array(s.length / n); for (let i = 0, j = 0; i < o.length; i++) { let v = 0; for (let k = 0; k < n; k++) v = v * 90 + KD_YER[s.charCodeAt(j++)]; o[i] = v; } return o; }
const kdGunNo = (t) => Date.parse(t + 'T00:00:00Z') / 864e5, kdIso = (g) => new Date(g * 864e5).toISOString().slice(0, 10);
function kdTakvim(t0, g, ek) { const o = [kdGunNo(t0)]; for (let i = 0; i < g.length; i++) o.push(o[i] + KD_YER[g.charCodeAt(i)]); (ek || []).forEach((t) => o.push(kdGunNo(t))); return Int32Array.from(o); }
function kdFiyat(s, ek) { // düzeyler → son güne göre fiyat
  const d = kdOku(s.c, 2), n = d.length + 1, m = ek ? ek[0].length : 0, L = new Float64Array(n + m); L[0] = s.l0; for (let i = 1; i < n; i++) L[i] = L[i - 1] + d[i - 1] - 4000; for (let i = 0; i < m; i++) L[n + i] = ek[0][i];
  const z = L[n + m - 1]; return L.map((v) => Math.exp((v - z) / 1e4));
}
function kdAralik(c, bas, s, ek) { // gün içi en yüksek ve en düşük; olmayan günlerde kapanış
  const v = kdOku(s + (ek ? ek[1] : ''), 3), h = Float64Array.from(c), l = Float64Array.from(c); for (let i = 0; i < v.length && bas + i < c.length; i++) { const a = Math.floor(v[i] / 853), b = v[i] % 853; h[bas + i] = c[bas + i] * Math.exp(a / 4000); l[bas + i] = c[bas + i] / Math.exp(b / 4000); } return [h, l];
}
function kdNakit(t, N, e, ekGun, ekDeg) { // boştaki paranın birikimli logaritmik getirisi, gün gün
  const t0 = kdGunNo(N.t0), G = N.g.map((x) => [x[0] + t0, x[1]]), son = kdGunNo(e); (ekGun || []).forEach((g, i) => { const q = kdGunNo(g); if (q > son) G.push([q, N.son + ekDeg[i]]); });
  const o = new Float64Array(t.length); let k = 0; for (let i = 0; i < t.length; i++) { while (k < G.length - 2 && G[k + 1][0] < t[i]) k++; const [a, p] = G[k], [b, q] = G[Math.min(k + 1, G.length - 1)]; o[i] = (b > a ? p + (q - p) * Math.max(0, (t[i] - a) / (b - a)) : p) / 1e5; } return o;
}
/* T: seri/000.json, A: seri/001.json, S: seri/son.json, H: hissenin dosyası, p: bugünkü fiyat */
function kdKur(kod, { T, A, S, H, p }) {
  const altin = kod === 'ONS' || kod === 'GRAM', s = S || { g: [], n: [], og: [], on: [], s: {} };
  if (altin) {
    const uy = s.e === undefined || !s.og || !s.og.length || s.og[0] > A.e, og = uy ? s.og || [] : [], t = kdTakvim(A.t0, A.g, og), ek = (k) => (uy && s.s[k] ? s.s[k] : null);
    let c = kdFiyat(A.ons, ek('ONS')), [h, l] = kdAralik(c, A.ons.hi, A.ons.h, ek('ONS')), tt = t, n = kdNakit(t, A.n, A.e, og, uy ? s.on : []), hi = A.ons.hi;
    if (kod === 'GRAM') { // gram = ons × dolar; nakit PPF
      const i0 = A.usd.i, u = kdFiyat(A.usd, ek('USD')); tt = t.slice(i0); c = c.slice(i0).map((v, i) => v * u[i]); h = h.slice(i0).map((v, i) => v * u[i]); l = l.slice(i0).map((v, i) => v * u[i]); n = kdNakit(tt, T.n, T.e, s.g, s.n); hi = 0;
    }
    const k = (p || 1) / c[c.length - 1], f = (a) => a.map((v) => v * k); return { kod, tur: 'altin', t: tt, c: f(c), h: f(h), l: f(l), n, x: null, hi };
  }
  const eu = s.e === T.e, t = kdTakvim(T.t0, T.g, eu ? s.g : []), xc = kdFiyat(T.xu, eu ? s.s.XU : null), nk = kdNakit(t, T.n, T.e, eu ? s.g : [], eu ? s.n : []), D = kod === 'XU' ? T.xu : H, ek = eu ? s.s[kod] : null;
  let c = kdFiyat(D, ek); const [h, l] = kdAralik(c, 0, D.h, ek), i0 = D.i || 0, k = (p || 1) / c[c.length - 1], f = (a) => a.map((v) => v * k), son = i0 + c.length;
  return { kod, tur: kod === 'XU' ? 'endeks' : 'hisse', t: t.slice(i0, son), c: f(c), h: f(h), l: f(l), n: nk.slice(i0, son), x: kod === 'XU' ? null : xc.slice(i0, son), hi: 0 };
}

/* ---------- göstergeler; NaN = daha hesaplanamadı (motordaki tanımlarla aynı) ---------- */
function kdSma(a, n) { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function kdUstel(a, k, n) { const o = new Float64Array(a.length).fill(NaN); let e = a[0]; for (let i = 0; i < a.length; i++) { e = i ? e + k * (a[i] - e) : a[0]; if (i >= n - 1) o[i] = e; } return o; }
const kdEma = (a, n) => kdUstel(a, 2 / (n + 1), n), kdWil = (a, n) => kdUstel(a, 1 / n, n);
function kdWma(a, n) { const o = new Float64Array(a.length).fill(NaN), b = n * (n + 1) / 2; let s = 0, w = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; w += (i + 1) * a[i]; } else { w += n * a[i] - s; s += a[i] - a[i - n]; } if (i >= n - 1) o[i] = w / b; } return o; }
const kdOrt = (a, n, tur) => (tur === 'e' ? kdEma : tur === 'a' ? kdWma : kdSma)(a, n);
function kdUc(a, n, enb) { const o = new Float64Array(a.length).fill(NaN), q = []; for (let i = 0; i < a.length; i++) { while (q.length && (enb ? a[q[q.length - 1]] <= a[i] : a[q[q.length - 1]] >= a[i])) q.pop(); q.push(i); if (q[0] <= i - n) q.shift(); if (i >= n - 1) o[i] = a[q[0]]; } return o; }
function kdStd(a, m, n) { const o = new Float64Array(a.length).fill(NaN); for (let i = n - 1; i < a.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; }
function kdRsi(c, n) { const u = new Float64Array(c.length), w = new Float64Array(c.length); for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; u[i] = Math.max(d, 0); w[i] = Math.max(-d, 0); } const a = kdWil(u, n), b = kdWil(w, n); return a.map((v, i) => 100 - 100 / (1 + v / (b[i] || 1e-12))); }
function kdMacd(c, a, b, s) { const x = kdEma(c, a), y = kdEma(c, b), m = x.map((v, i) => v - y[i]), g = new Float64Array(c.length).fill(NaN); let e = NaN; for (let i = 0; i < m.length; i++) { if (isNaN(m[i])) continue; e = isNaN(e) ? m[i] : e + 2 / (s + 1) * (m[i] - e); g[i] = e; } return [m, g]; }
function kdAtr(h, l, c, n) { return kdWil(c.map((v, i) => { const p = i ? c[i - 1] : c[0]; return Math.max(h[i] - l[i], Math.abs(h[i] - p), Math.abs(l[i] - p)); }), n); }
function kdSuper(h, l, c, n, k) { // [yukarı mı, çizgi]
  const a = kdAtr(h, l, c, n), o = new Uint8Array(c.length), z = new Float64Array(c.length).fill(NaN); let u = NaN, d = NaN, t = true;
  for (let i = 0; i < c.length; i++) {
    if (isNaN(a[i])) continue; const m = (h[i] + l[i]) / 2, bu = m + k * a[i], bd = m - k * a[i];
    if (isNaN(u)) { u = bu; d = bd; } else { u = bu < u || c[i - 1] > u ? bu : u; d = bd > d || c[i - 1] < d ? bd : d; }
    if (t && c[i] < d) { t = false; u = bu; } else if (!t && c[i] > u) { t = true; d = bd; }
    o[i] = t ? 1 : 0; z[i] = t ? d : u;
  }
  return [o, z];
}
const kdStok = (h, l, c, n) => { const a = kdUc(h, n, true), b = kdUc(l, n, false); return kdSma2(c.map((v, i) => (v - b[i]) / (a[i] - b[i] || 1e-12) * 100), 3); };
function kdSma2(a, n) { const o = new Float64Array(a.length).fill(NaN); for (let i = n - 1; i < a.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; o[i] = s / n; } return o; } // başında NaN olan dizi için
const kdGetiri = (a, n) => a.map((v, i) => (i >= n ? v / a[i - n] - 1 : NaN));
const KD_B = new WeakMap(); // göstergeler aynı seride yeniden hesaplanmaz
function kdBel(A, ad, f) { let m = KD_B.get(A); if (!m) KD_B.set(A, m = new Map()); if (!m.has(ad)) { if (m.size > 60) m.clear(); m.set(ad, f()); } return m.get(ad); }
const kdO = (A, n, tur) => kdBel(A, `o${n}${tur}`, () => kdOrt(A.c, n, tur));

/* ---------- şartlar: { ad (seçim listesinde), p: [[ad, varsayılan, en az, en çok, adım, birim]], f: gün gün 0/1, yz: cümle, din: alıştan sonrasına bakar } ----------
   Ölçü adları: gün, tur (ortalama türü), yuzde, kat, deger, kap (üst üste kapanış) */
const KD_TUR = { s: 'basit', e: 'üssel', a: 'ağırlıklı' }, kdTurAd = (t) => (t === 's' || !t ? '' : `${KD_TUR[t]} `);
const kdM = (n, f) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) if (f(i)) o[i] = 1; return o; };
function kdUstUste(m, k) { if (!(k > 1)) return m; const o = new Uint8Array(m.length); let s = 0; for (let i = 0; i < m.length; i++) { s = m[i] ? s + 1 : 0; if (s >= k) o[i] = 1; } return o; }
const kdGun = (v, ad = 'Gün', enc = 400) => ({ k: 'gun', ad, v, a: 2, b: enc, s: 1 }), kdTurO = { k: 'tur', ad: 'Ortalama', v: 's' }, kdKap = { k: 'kap', ad: 'Üst üste kapanış', v: 1, a: 1, b: 20, s: 1 }, kdYuz = (ad, v, a, b) => ({ k: 'yuzde', ad, v, a, b, s: 1 }), kdKat = (v) => ({ k: 'kat', ad: 'Kat', v, a: 0.5, b: 10, s: 0.5 }), kdDeg = (ad, v) => ({ k: 'deger', ad, v, a: 1, b: 99, s: 1 });
const kdY = (x) => `%${String(Math.round(x * 100) / 100).replace('.', ',')}`, kdKapYz = (k) => (k > 1 ? `, üst üste ${k} kapanış` : '');
const kdFy = (us) => ({ p: [kdGun(75), kdTurO, kdYuz('En az %', 0, 0, 50), kdKap], f: (A, [n, t, q, k]) => { const o = kdO(A, n, t), z = us ? 1 + q / 100 : 1 - q / 100; return kdUstUste(kdM(A.c.length, us ? (i) => A.c[i] > o[i] * z : (i) => A.c[i] < o[i] * z), k); }, yz: ([n, t, q, k]) => `fiyat, ${n} günlük ${kdTurAd(t)}ortalamanın ${q ? `${kdY(q)} ` : ''}${us ? 'üstünde' : 'altında'}${kdKapYz(k)}` });
const kdOo = (us) => ({ p: [kdGun(75, 'Kısa'), kdGun(250, 'Uzun'), kdTurO], f: (A, [a, b, t]) => { const x = kdO(A, a, t), y = kdO(A, b, t); return kdM(A.c.length, us ? (i) => x[i] > y[i] : (i) => x[i] <= y[i]); }, yz: ([a, b, t]) => `${a} günlük ${kdTurAd(t)}ortalama, ${b} günlüğün ${us ? 'üstünde' : 'altında'}` });
const kdMk = (us) => ({ p: [kdGun(75, 'Kısa'), kdGun(250, 'Uzun'), kdTurO, kdYuz('Arası %', 15, 0, 200)], f: (A, [a, b, t, q]) => { const x = kdO(A, a, t), y = kdO(A, b, t); return kdM(A.c.length, us ? (i) => x[i] / y[i] - 1 > q / 100 : (i) => x[i] / y[i] - 1 <= q / 100); }, yz: ([a, b, t, q]) => `${a} günlük ${kdTurAd(t)}ortalama, ${b} günlüğün ${us ? `${kdY(q)}'${kdDen(q)} çok üstünde` : `en çok ${kdY(q)} üstünde`}` });
const kdRs = (us) => ({ p: [kdGun(14, 'Gün', 100), kdDeg('Değer', us ? 70 : 30)], f: (A, [n, q]) => { const r = kdBel(A, `r${n}`, () => kdRsi(A.c, n)); return kdM(r.length, us ? (i) => r[i] > q : (i) => r[i] < q); }, yz: ([n, q]) => `RSI ${n}, ${q}'${kdEk(q, 'in')} ${us ? 'üstünde' : 'altında'}` });
const kdMc = (us) => ({ p: [kdGun(12, 'Kısa', 100), kdGun(26, 'Uzun', 200), kdGun(9, 'Sinyal', 60)], f: (A, [a, b, s]) => { const [m, g] = kdBel(A, `m${a},${b},${s}`, () => kdMacd(A.c, a, b, s)); return kdM(m.length, us ? (i) => m[i] > g[i] : (i) => m[i] <= g[i]); }, yz: ([a, b, s]) => `MACD ${a}-${b}-${s}, sinyalinin ${us ? 'üstünde' : 'altında'}` });
const kdSt = (us) => ({ p: [kdGun(10, 'Gün', 100), kdKat(3)], gi: 1, f: (A, [n, k]) => { const o = kdBel(A, `s${n},${k}`, () => kdSuper(A.h, A.l, A.c, n, k)); return kdM(A.c.length, us ? (i) => o[0][i] : (i) => !o[0][i] && !isNaN(o[1][i])); }, yz: ([n, k]) => `Supertrend ${n}-${String(k).replace('.', ',')} ${us ? 'yukarı' : 'aşağı'}` });
const kdBb = (us) => ({ p: [kdGun(20, 'Gün', 200), kdKat(2)], f: (A, [n, k]) => { const m = kdO(A, n, 's'), s = kdBel(A, `d${n}`, () => kdStd(A.c, m, n)); return kdM(A.c.length, us ? (i) => A.c[i] > m[i] + k * s[i] : (i) => A.c[i] < m[i] - k * s[i]); }, yz: ([n, k]) => `fiyat, Bollinger ${n}-${String(k).replace('.', ',')} ${us ? 'üst bandının üstünde' : 'alt bandının altında'}` });
const kdSk = (us) => ({ p: [kdGun(14, 'Gün', 100), kdDeg('Değer', us ? 80 : 20)], gi: 1, f: (A, [n, q]) => { const r = kdBel(A, `k${n}`, () => kdStok(A.h, A.l, A.c, n)); return kdM(r.length, us ? (i) => r[i] > q : (i) => r[i] < q); }, yz: ([n, q]) => `Stokastik ${n}, ${q}'${kdEk(q, 'in')} ${us ? 'üstünde' : 'altında'}` });
const kdZr = (us) => ({ p: [kdGun(us ? 250 : 100)], f: (A, [n]) => { const u = kdBel(A, `${us ? 'z' : 'y'}${n}`, () => kdUc(A.c, n, us)); return kdM(u.length, us ? (i) => A.c[i] >= u[i] : (i) => A.c[i] <= u[i]); }, yz: ([n]) => `son ${n} günün en ${us ? 'yüksek' : 'düşük'} kapanışı` });
const kdGt = (us) => ({ p: [kdGun(250), kdYuz('Getiri %', 0, -90, 500)], f: (A, [n, q]) => { const g = kdBel(A, `g${n}`, () => kdGetiri(A.c, n)); return kdM(g.length, us ? (i) => g[i] > q / 100 : (i) => g[i] <= q / 100); }, yz: ([n, q]) => (q ? `${n} günlük getiri, ${q < 0 ? '−' : ''}${kdY(Math.abs(q))}'${kdEk(Math.abs(q), 'in')} ${us ? 'üstünde' : 'altında'}` : `${n} günlük getiri ${us ? 'artı' : 'eksi'}`) });
const kdPp = (us) => ({ p: [kdGun(250)], f: (A, [n]) => kdM(A.c.length, us ? (i) => i >= n && Math.log(A.c[i] / A.c[i - n]) > A.n[i] - A.n[i - n] : (i) => i >= n && Math.log(A.c[i] / A.c[i - n]) <= A.n[i] - A.n[i - n]), yz: ([n], A) => `${n} günde ${A && A.kod === 'ONS' ? 'ABD bonosunu' : "PPF'yi"} ${us ? 'geçti' : 'geçemedi'}` });
const kdEg = (us) => ({ p: [kdGun(200)], hisse: 1, f: (A, [n]) => { const [r, o] = kdBel(A, `e${n}`, () => { const q = A.c.map((v, i) => v / A.x[i]); return [q, kdSma(q, n)]; }); return kdM(r.length, us ? (i) => r[i] > o[i] : (i) => r[i] <= o[i]); }, yz: ([n]) => `BIST100'e göre ${us ? 'güçlü' : 'zayıf'} (${n} gün)` });
const kdBx = (us) => ({ p: [kdGun(200)], hisse: 1, f: (A, [n]) => { const o = kdBel(A, `x${n}`, () => kdSma(A.x, n)); return kdM(A.x.length, us ? (i) => A.x[i] > o[i] : (i) => A.x[i] <= o[i]); }, yz: ([n]) => `BIST100, ${n} günlük ortalamasının ${us ? 'üstünde' : 'altında'}` });
const kdEk = (x, tur) => (typeof sayiEk === 'function' ? sayiEk(String(Math.round(x * 100) / 100).replace('.', ','), tur) : ''), kdDen = (x) => kdEk(x, 'den');
const KD_K = {
  fu: { ad: 'Fiyat ortalamanın üstünde', gr: 0, ...kdFy(true) }, fa: { ad: 'Fiyat ortalamanın altında', gr: 0, ...kdFy(false) },
  ou: { ad: 'Kısa ortalama uzunun üstünde', gr: 0, ...kdOo(true) }, oa: { ad: 'Kısa ortalama uzunun altında', gr: 0, ...kdOo(false) },
  mg: { ad: 'İki ortalamanın arası çok açık', gr: 0, ...kdMk(true) }, md: { ad: 'İki ortalamanın arası dar', gr: 0, ...kdMk(false) },
  zu: { ad: 'Günlerin en yüksek kapanışı', gr: 1, ...kdZr(true) }, zd: { ad: 'Günlerin en düşük kapanışı', gr: 1, ...kdZr(false) },
  gu: { ad: 'Getirisi şunun üstünde', gr: 1, ...kdGt(true) }, gd: { ad: 'Getirisi şunun altında', gr: 1, ...kdGt(false) },
  pu: { ad: "PPF'yi geçti", gr: 1, ...kdPp(true) }, pd: { ad: "PPF'yi geçemedi", gr: 1, ...kdPp(false) },
  ru: { ad: 'RSI şunun üstünde', gr: 2, ...kdRs(true) }, ra: { ad: 'RSI şunun altında', gr: 2, ...kdRs(false) },
  mu: { ad: 'MACD sinyalin üstünde', gr: 2, ...kdMc(true) }, ma: { ad: 'MACD sinyalin altında', gr: 2, ...kdMc(false) },
  su: { ad: 'Supertrend yukarı', gr: 2, ...kdSt(true) }, sa: { ad: 'Supertrend aşağı', gr: 2, ...kdSt(false) },
  bu: { ad: 'Bollinger üst bandının üstünde', gr: 2, ...kdBb(true) }, ba: { ad: 'Bollinger alt bandının altında', gr: 2, ...kdBb(false) },
  ku: { ad: 'Stokastik şunun üstünde', gr: 2, ...kdSk(true) }, ka: { ad: 'Stokastik şunun altında', gr: 2, ...kdSk(false) },
  eu: { ad: "BIST100'e göre güçlü", gr: 3, ...kdEg(true) }, ed: { ad: "BIST100'e göre zayıf", gr: 3, ...kdEg(false) },
  xu: { ad: 'BIST100 ortalamasının üstünde', gr: 3, ...kdBx(true) }, xd: { ad: 'BIST100 ortalamasının altında', gr: 3, ...kdBx(false) },
  iz: { ad: 'Alıştan sonraki zirveden düşünce', gr: 4, sat: 1, p: [kdYuz('Düşüş %', 15, 1, 90)], din: ([q]) => (P) => P.c / P.z - 1 <= -q / 100, yz: ([q]) => `alıştan sonraki zirveden ${kdY(q)} düşünce` },
  zk: { ad: 'Zarar şu kadar olunca', gr: 4, sat: 1, p: [kdYuz('Zarar %', 10, 1, 90)], din: ([q]) => (P) => P.c / P.a - 1 <= -q / 100, yz: ([q]) => `zarar ${kdY(q)} olunca` },
  kr: { ad: 'Kâr şu kadar olunca', gr: 4, sat: 1, p: [kdYuz('Kâr %', 30, 1, 1000)], din: ([q]) => (P) => P.c / P.a - 1 >= q / 100, yz: ([q]) => `kâr ${kdY(q)} olunca` },
  gn: { ad: 'Şu kadar iş günü geçince', gr: 4, sat: 1, p: [kdGun(60, 'İş günü', 1000)], din: ([q]) => (P) => P.g >= q, yz: ([q]) => `${q} iş günü geçince` }
};
const KD_GR = ['Ortalamalar', 'Fiyatın kendisi', 'Göstergeler', "BIST100'e göre", 'Alıştan sonra'];
const kdVars = (k) => KD_K[k].p.map((x) => x.v);
const kdUygun = (k, A) => !KD_K[k].hisse || (A && A.tur === 'hisse');

/* ---------- kural: { al: [[şart, şart], [şart]], sat: … }; iç liste «ve», dış liste «ya da»; şart: [ad, ölçüler] ---------- */
const kdCumle = (G, A) => G.map((g) => g.map(([k, p]) => KD_K[k].yz(p, A)).join(' ve ')).join(' ya da ');
const kdAnahtar = (R) => JSON.stringify([R.al, R.sat]);
const KD_ORAN = { ONS: [0.001, 0.0025], GRAM: [0.002, 0.0035] }; // her alış ve satışta masraf, altını taşımanın yıllık gideri
function kdDonem(A) { // ölçümün başı ve ikinci dönemin başı (gün sırası)
  const ilk = (t) => { const g = kdGunNo(t); let i = 0; while (i < A.t.length && A.t[i] < g) i++; return i; }, n = A.t.length;
  if (A.kod === 'ONS') return { i0: ilk('1972-01-01'), i1: ilk('2000-01-01') }; if (A.kod === 'GRAM') return { i0: ilk('2005-01-01'), i1: ilk('2016-01-01') };
  const i0 = Math.max(ilk('2010-01-01'), Math.min(252, n - 1)), g = n - i0; if (A.t[i0] <= kdGunNo('2012-12-31')) return { i0, i1: ilk('2018-01-01') }; return { i0, i1: g >= 1250 ? i0 + (g >> 1) : null };
}
function kdKos(A, R, o = {}) {
  const n = A.c.length, c = A.c, [m0, tas] = KD_ORAN[A.kod] || [0.002, 0], m = o.masraf === undefined ? m0 : o.masraf, lm = Math.log(1 - m), lt = Math.log(1 - tas) / 252, { i0, i1 } = o.donem || kdDonem(A);
  const hz = (G) => G.map((g) => { const s = g.filter(([k]) => !KD_K[k].din).map(([k, p]) => KD_K[k].f(A, p)), d = g.filter(([k]) => KD_K[k].din).map(([k, p]) => KD_K[k].din(p)); return { s, d }; }), al = hz(R.al), sat = hz(R.sat), hep = (s, i) => { for (const x of s) if (!x[i]) return false; return true; };
  const st = new Uint8Array(n), IS = []; let h = 0, bek = 0, gir = 0, z = 0, ac = null;
  for (let i = 0; i < n; i++) {
    if (h) {
      let s = 0; if (i >= gir) { z = i === gir ? c[i] : Math.max(z, c[i]); const P = { c: c[i], a: c[gir], z, g: i - gir }; for (const g of sat) if (hep(g.s, i) && g.d.every((f) => f(P))) { s = g.d.length ? 2 : 1; break; } } else for (const g of sat) if (!g.d.length && hep(g.s, i)) { s = 1; break; }
      if (s) { h = 0; bek = s === 2 ? 1 : 0; ac.s = i + 1 < n ? i + 1 : null; ac.si = i; IS.push(ac); ac = null; } // zarar, kâr ya da süreyle satılınca alış şartı bozulup yeniden oluşana kadar beklenir
    } else {
      const a = al.some((g) => hep(g.s, i)); if (bek && !a) bek = 0;
      if (a && !bek && !sat.some((g) => !g.d.length && hep(g.s, i))) { h = 1; gir = i + 1; ac = { a: i + 1 < n ? i + 1 : null, ai: i }; }
    }
    st[i] = h;
  }
  const D = [[i0, i1 === null ? n : i1]]; if (i1 !== null) D.push([i1, n]);
  const E = new Float64Array(n), Q = new Float64Array(n), out = []; let ph = 0, e = 0, q = 0;
  for (const [a, b] of D) { // dönem dönem: kural, tutmak, boşta; en derin düşüş dönemin içinde
    let g = 0, t = 0, k = 0, pk = 0, pt = 0, d = 0, dt = 0, is = 0, ic = 0;
    for (let u = a; u < b; u++) {
      const s = u >= 2 ? st[u - 2] : 0, r = u ? Math.log(c[u] / c[u - 1]) + lt : 0, f = u ? A.n[u] - A.n[u - 1] : 0; let x = s ? r : f; if (s !== ph) { x += lm; ph = s; is++; }
      ic += s; g += x; t += r; k += f; e += x; q += r; E[u] = e; Q[u] = q; pk = Math.max(pk, g); pt = Math.max(pt, t); d = Math.min(d, g - pk); dt = Math.min(dt, t - pt);
    }
    const y = Math.max(0.05, (A.t[b - 1] - A.t[Math.max(0, a - 1)]) / 365.25), yl = (v) => (Math.exp(v / y) - 1) * 100; out.push({ a, b, y, kural: yl(g), tut: yl(t), nakit: yl(k), dus: (Math.exp(d) - 1) * 100, dusT: (Math.exp(dt) - 1) * 100, islem: is, ic: ic / (b - a) });
  }
  if (ac) IS.push({ ...ac, s: null, si: null });
  const L = IS.filter((x) => x.a !== null && x.a >= i0).map((x) => { const p = x.s === null ? n - 1 : x.s; return { a: x.a, s: x.s, g: (c[p] / c[x.a] * (1 - m) * (x.s === null ? 1 : 1 - m) - 1) * 100 }; }), T = kdTop(out, A);
  let bas = n - 1; while (bas > 0 && st[bas - 1] === st[n - 1]) bas--;
  return { D: out, T, L, st, E, Q, i0, i1, m, simdi: { h: st[n - 1], t: kdIso(A.t[bas]), i: bas } };
}
function kdTop(D, A) { // iki dönem birlikte
  if (D.length === 1) return D[0]; const y = D.reduce((s, x) => s + x.y, 0), f = (k) => (Math.exp(D.reduce((s, x) => s + Math.log(1 + x[k] / 100) * x.y, 0) / y) - 1) * 100;
  return { a: D[0].a, b: D[1].b, y, kural: f('kural'), tut: f('tut'), nakit: f('nakit'), dus: Math.min(...D.map((x) => x.dus)), dusT: Math.min(...D.map((x) => x.dusT)), islem: D[0].islem + D[1].islem, ic: D.reduce((s, x) => s + x.ic * (x.b - x.a), 0) / D.reduce((s, x) => s + x.b - x.a, 0) };
}
/* yakın ayarlar: her sayı tek tek %20 aşağı ve yukarı oynatılır; aynı sayı alışta ve satışta geçiyorsa birlikte oynar (75 iki yerdeyse ikisi de 60 olur) */
function kdYakin(R) {
  const S = new Map(); [...R.al, ...R.sat].flat().forEach(([k, p]) => KD_K[k].p.forEach((x, i) => { if (typeof p[i] === 'number' && x.k !== 'kap' && p[i] > 0) S.set(`${x.k}|${p[i]}`, [x, p[i]]); }));
  const o = []; for (const [x, v] of S.values()) for (const f of [0.8, 1.25]) {
    let y = v * f; y = x.s === 1 ? Math.round(y) : Math.round(y / x.s) * x.s; if (y === v) y = v + (f < 1 ? -x.s : x.s); if (y < x.a || y > x.b) continue;
    const de = (G) => G.map((g) => g.map(([k, p]) => [k, p.map((q, i) => (KD_K[k].p[i].k === x.k && q === v ? y : q))])); o.push({ al: de(R.al), sat: de(R.sat) });
  }
  return o;
}
const kdGecti = (r, pay = 0) => r.D.map((d) => d.kural > d.tut + pay); // dönem dönem: tutmayı geçti mi
if (typeof module !== 'undefined') module.exports = { kdKur, kdKos, kdYakin, kdDonem, kdGecti, kdCumle, kdAnahtar, kdVars, KD_K, KD_GR, kdOrt, kdRsi, kdMacd, kdSuper, kdStok, kdUc, kdStd, kdIso, kdGunNo };
