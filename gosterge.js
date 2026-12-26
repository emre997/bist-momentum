/* Bilgi göstergeleri: satış sınırı, borsanın dönüşü, kilit riski, kaç farklı hisse, beklenen reel faiz. Hiçbiri kararı değiştirmez.
   Veri: data.json (motor: uyari.py, beklenti.py) ve birlik.json. Portföy telefondan çıkmaz. app.js'ten sonra yüklenir. */
'use strict';

/* ---------- satış sınırı: yarın bunun altında kapanırsa satış sinyali çıkar ---------- */
const GS_YAKIN = 3; // yüzde; bu kadar yakınken testte ertesi gün satış gelme oranı %31 (12.658 hisse günü)
function gsGun() { // sınırın geçerli olduğu kapanış: Bugün, Yarın ya da gün adı; veri bir günden eskiyse boş
  const n = neZaman(); return bugunIso() > sonrakiIsGunu(D.dataDate) ? '' : n.charAt(0) + n.slice(1).toLocaleLowerCase('tr-TR');
}
const gsGunK = () => gsGun().toLocaleLowerCase('tr-TR');
function gsSinir(s) { // { f: sınır, y: son fiyata göre yüzde (eksi: altında), olur: yarın bir günde inilebilir mi }
  if (!s || s.x || !s.sf || !s.p || !gsGun()) return null; const y = (s.sf / s.p - 1) * 100;
  return { f: s.sf, y, olur: y > -10 };
}
const gsKac = (q) => (q.y > 0 ? `şimdiki fiyat bunun %${nf(1).format(q.y)} altında` : `şimdiki fiyattan %${nf(1).format(-q.y)} aşağıda`);
const gsYakinlar = (H) => H.map((x) => ({ x, q: gsSinir(x.s) })).filter((a) => a.q).sort((a, b) => b.q.y - a.q.y);
function gsSinirSatir(s) { // hisse kutusunda
  const q = gsSinir(s); if (!q) return '';
  return bks('Satış sınırı', `<span class="nw">${num(q.f, 2)} TL</span>`, q.y > -GS_YAKIN ? 'am' : '', q.olur ? `${gsGunK()} bunun altında kapanırsa satılır; ${gsKac(q)}` : `${gsGunK()} taban olsa bile satış çıkmaz`);
}
function gsSinirKisa(s) { const q = gsSinir(s); return q && q.y > -GS_YAKIN ? `<span class="small am gs-s">${gsGun()} ${num(q.f, 2)} altında kapanırsa satılır</span>` : ''; }
function gsSinirKarar(H) { // karar kartındaki dördüncü soru: cümle ve kutu
  const L = gsYakinlar(H); if (!L.length) return { ek: '', ic: '' }; const y = L.filter((a) => a.q.y > -GS_YAKIN);
  return { ek: y.length ? ` Satışa yakın: <b>${y.slice(0, 3).map((a) => a.x.code).join(', ')}</b>.` : '',
    ic: `<div class="yol-k"><b>${gsGun()} hangi fiyatın altında kapanırsa satılır?</b></div>${L.map((a) => bks(a.x.code, `${num(a.q.f, 2)} TL`, a.q.y > -GS_YAKIN ? 'am' : '', a.q.olur ? gsKac(a.q) : `${gsGunK()} olmaz, çok uzak`)).join('')}<p class="note">Tahmin değil, ortalamaların hesabı; her akşam değişir. Sınıra %${GS_YAKIN}’ten yakınken testte ertesi gün satış gelme oranı %31.</p>` };
}

/* ---------- borsanın dönüşü ---------- */
const GS_DONUS = { n: 13, kotu: 8 }; // 2010–2026: en az 20 iş günü zayıftan sonra güçlüye dönüş; 20 iş gününde yeniden bozulan
const gsDonusSoz = `2010’dan beri böyle ${GS_DONUS.n} dönüşün ${GS_DONUS.kotu} tanesi 20 iş günü içinde geri bozuldu`;
function gsDonus() { const d = D.market && D.market.ok && D.market.donus; return d && d.gun < 20 ? d : null; }
function gsDonusNot() { // emirler kartında, alış varken
  const d = gsDonus(); if (!d) return '';
  return `<div class="kontrol"><b>Borsa ${d.gun === 0 ? 'yeni' : `${d.gun} iş günü önce`} güçlendi.</b> ${gsDonusSoz}. Kural yine almayı söyler; bozulursa hisseler satış sinyaliyle ya da ay sonunda çıkar. Erken bir satış seni şaşırtmasın.</div>`;
}
const gsDonusKutu = (ok) => `<div class="yol-k"><b>${ok ? 'Dönüş kalıcı mı?' : 'Güçlenince kalıcı olur mu?'}</b> ${gsDonus() ? `Borsa ${kisaTarih(gsDonus().date)} günü güçlendi. ` : ''}Her zaman değil: ${gsDonusSoz}. Hangisinin kalıcı olacağını önceden ayıran bir işaret bulamadık; hisselerin çoğunun yükselmesi de ayırmadı.</div>`;

/* ---------- kilit riski ---------- */
function gsKilit(kod) { // 2: en az iki işaret, 1: yalnız borsanın 3 katından fazla yükselmiş, 0: yok
  const k = D.stocks[kod] && D.stocks[kod].kr; if (!Array.isArray(k)) return null; const sv = k[0] >= 2 ? 2 : k[1] > 3 ? 1 : 0;
  return sv ? { sv, kat: k[1], up: k[2], duz: k[3] } : null;
}
function gsKilitIc(k, elde) {
  const is = (var_, ad, deger) => bks(ad, `${deger}${var_ ? ' ✓' : ''}`, var_ ? 'am' : '');
  return `<p>Hisse tabana kilitlenirse satmak istediğin gün satamazsın. Şu üç işaret, kilitlenen hisselerde sık görüldü:</p>
    ${is(k.kat > 3, 'BIST100’ün kaç katı yükselmiş?', `${virgul(k.kat, 1)} kat`)}${is(k.up > 65, 'Son 60 günün kaçında yükselmiş?', `%${k.up}`)}${is(k.duz > 95, 'Çizgisi ne kadar düzgün?', `%${k.duz}`)}
    <p class="note">Sınırlar: 3 kat, %65, %95.</p>
    <div class="yol-k"><b>Geçmişte ne oldu?</b> 2010’dan beri ay sonu listesinin ilk 10’undan sonraki 2 ayda kilitlenenler:</div>
    ${bks('İşaret yok', '%1', '', '1.184 hissenin 8’i')}${bks('Yalnız 3 katı aşmış', '%5', k.sv === 1 ? 'am' : '', '42 hissenin 2’si')}${bks('2 ya da 3 işaret', '%28', k.sv === 2 ? 'am' : '', '32 hissenin 9’u')}
    <div class="yol-k"><b>Ne yapabilirsin?</b> ${elde ? 'Elinde olduğu için kural değişmez. Satış sinyali gelirse hiç bekletme: kilitlenen hissede bir gün bile önemli.' : k.sv === 2 ? 'Kural almayı söylüyor, karar senin. Testte iki işaretli hisseyi hiç almamak getiriyi yılda 0,6 puan artırdı, en derin düşüşü değiştirmedi. “Bu alımı atla” dersen yerine sıradaki hisse gelir; onun sonucu da benzerdi.' : 'Kurala uy. Tek işaret zayıf bir uyarıdır; 42 hissenin 40’ı kilitlenmedi.'}</div>
    <p class="note">Kesin kanıt değil: örnek az ve sınırlar 2026’daki kilitlenmelerden sonra seçildi. Kaçırdığı da oldu: Ağustos 2026 sonunda eski kuralın listesinde olup kilitlenen üç hissenin yalnız birinde birden çok işaret vardı. Kâr şartı üçünü de elerdi. İşaretlilerin bir kısmı çok da kazandırdı.</p>`;
}
const gsKilitTag = (kod) => { const k = gsKilit(kod); return k && k.sv === 2 ? '<span class="tag">⚠ kilit riski</span>' : ''; };
function gsKilitNot(kod) { // alış satırında
  const k = gsKilit(kod); if (!k) return ''; const b = [k.kat > 3 ? `borsanın ${virgul(k.kat, 1)} katı yükselmiş` : '', k.up > 65 ? `günlerin %${k.up} kadarında artmış` : '', k.duz > 95 ? 'çizgisi fazla düzgün' : ''].filter(Boolean);
  return `<b>${k.sv === 2 ? 'Kilit riski' : 'Dikkat'}:</b> ${b.join(', ')}. ${dok('kr_' + kod, 'Ne yapmalıyım?', `${kod}: ${k.sv === 2 ? 'kilit riski' : 'tek işaret'}`, gsKilitIc(k, false))}`;
}
function gsKilitSatir(kod, elde) { // hisse kutusunun içinde: kutu içinde kutu açılmaz, özet yazılır
  const k = gsKilit(kod); if (!k) return '';
  return bks('Kilit riski', k.sv === 2 ? 'yüksek' : 'dikkat', 'am', `borsanın ${virgul(k.kat, 1)} katı, günlerin %${k.up} kadarında artmış`) + (elde ? '<p class="note">Satış sinyali gelirse hiç bekletme.</p>' : '');
}

/* ---------- kaç farklı hissen var? ---------- */
let GS_B = null;
function gsBirlikUygula(b) { const iyi = b && typeof b.t === 'string' && b.s && typeof b.s === 'object' && Object.keys(b.s).length > 50; if (iyi) GS_B = b; return !!iyi; }
gsBirlikUygula(store.get('birlik', null));
fetch('birlik.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((b) => { if (b && (!GS_B || b.t !== GS_B.t) && gsBirlikUygula(b)) { store.set('birlik', b, true); if (window.BM_CIZ && !document.querySelector('#bk') && location.hash.startsWith('#portfoy')) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });
function gsKor(a, b) { // iki hissenin son 60 gündeki birlikte hareketi (−1…1)
  let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const p = a.charCodeAt(i), q = b.charCodeAt(i); if (p < 35 || q < 35) continue; n++; x += p; y += q; xx += p * p; yy += q * q; xy += p * q; }
  const v = (n * xx - x * x) * (n * yy - y * y); return n < 40 || !(v > 0) ? null : (n * xy - x * y) / Math.sqrt(v);
}
function gsBirlik(H) {
  if (!GS_B) return null; const L = H.map((x) => x.code).filter((k) => GS_B.s[k]), C = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const r = gsKor(GS_B.s[L[i]], GS_B.s[L[j]]); if (r !== null) C.push([r, L[i], L[j]]); }
  if (L.length < 3 || C.length < 3) return null; const o = C.reduce((a, c) => a + c[0], 0) / C.length, n = L.length;
  return { n, o, et: Math.max(1, Math.min(n, n / Math.max(1e-6, 1 + (n - 1) * o))), C: C.sort((a, b) => b[0] - a[0]), grup: o < 0.147 ? 0 : o < 0.23 ? 1 : 2, eksik: H.length - n };
}
function gsBirlikSatir(H) {
  const b = gsBirlik(H); if (!b) return ''; const et = Math.max(1, Math.round(b.et)), ad = ['iyi dağılmış', 'olağan', 'birlikte hareket ediyor'][b.grup];
  const T = [['Az birlikte', '−%5,4', '−%9,4'], ['Orta', '−%5,4', '−%9,6'], ['Çok birlikte', '−%7,8', '−%13,7']];
  const ic = `<p>${b.n} hissen var ama aynı günlerde birlikte inip çıktıkları için yaklaşık <b>${et} farklı hisse</b> gibi davranıyorlar. Sayı ne kadar küçükse kötü bir gün hepsini birden vurur.</p>
    ${bks('Ortalama birlikte hareket', nf(2).format(b.o), b.grup === 2 ? 'am' : '', '0: ilgisiz, 1: aynı')}
    <div class="yol-k"><b>En çok birlikte gidenler</b></div>${b.C.slice(0, 3).map(([r, x, y]) => bks(`${x} ve ${y}`, nf(2).format(r))).join('')}
    ${b.n >= 5 ? `<div class="yol-k"><b>Geçmişte ne fark etti?</b> Sistemin seçtiği 10 hissenin sonraki ay en derin düşüşü (135 ay):</div><div class="nb-t h"><span></span><span></span><span>Ortalama</span><span>Kötü ay</span></div>${T.map(([a, x, y], i) => `<div class="nb-t"><span>${i === b.grup ? `<b>${a}</b>` : a}</span><span>${i === b.grup ? 'sen' : ''}</span><span>${x}</span><b>${y}</b></div>`).join('')}<p class="note">Kötü ay: on aydan en kötüsü.</p>` : ''}
    <div class="yol-k"><b>Ne yapmalı?</b> Hisse değiştirme: aynı sektörden hisse sayısını sınırlamak testte kazandırmadı. Sayı küçükken sert bir düşüş daha olasıdır; şaşırıp kuralı bozma, yeter.</div>
    <p class="note">Son 60 iş günü, ${kisaTarih(GS_B.t)} itibarıyla; haftada bir yenilenir.${b.eksik > 0 ? ` ${b.eksik} hissenin verisi yok, hesaba katılmadı.` : ''} Hesap telefonunda yapılır.</p>`;
  return `<button class="nb gs-b" ${kt('birlik', 'Kaç farklı hissen var?', ic)}><span class="yol-m"><span class="nb-s">Kaç farklı hissen var?</span><span class="nb-a">${b.n} hisse, ${ad}</span></span><b class="nb-d ${b.grup === 2 ? 'am' : ''}">≈ ${et}</b></button>`;
}

/* ---------- beklenen reel faiz ---------- */
function gsBeklenti() {
  const b = D.bek; if (!b || typeof b.enf12 !== 'number' || typeof b.tlref !== 'number') return null;
  const faiz = typeof b.ort === 'number' ? b.ort : b.tlref, s = Array.isArray(b.sap) && b.sap.length ? b.sap[b.sap.length - 1] : null;
  return { b, faiz, r: faiz - b.enf12, s, kotu: s && s[3] > 0 ? faiz - b.enf12 - s[3] : null };
}
function gsBeklentiSatir() {
  const q = gsBeklenti(); if (!q) return ''; const { b, s } = q, ay = (k) => `${AYLAR[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`, isa = (x) => `${x >= 0 ? '+' : '−'}${virgul(Math.abs(x), 1)}`;
  const ic = `<p>Yukarıdaki fark geçmiş enflasyona bakar. Bu satır önümüzdeki 12 aya bakar: Merkez Bankası’nın ${ay(b.ay)} anketinde uzmanların beklediği rakamlar.</p>
    ${bks('Beklenen enflasyon', `%${virgul(b.enf12, 1)}`, '', '12 ay sonra, yıllık')}${bks('Bugünkü PPF faizi', `%${virgul(b.tlref, 1)}`, '', 'vergi öncesi')}${b.ort !== null && b.ort !== undefined ? bks('12 ayın ortalama faizi', `%${virgul(b.ort, 1)}`, '', `politika faizi %${virgul(b.faiz, 1)}’${sayiEk(virgul(b.faiz, 1), 'den')} %${virgul(b.faiz12, 1)}’${sayiEk(virgul(b.faiz12, 1), 'e')} inerse`) : ''}
    ${bks('Beklenen reel faiz', `${isa(q.r)} puan`, q.r < 0 ? 'dn' : 'up')}${q.kotu !== null ? bks('Anket yine şaşarsa', `${isa(q.kotu)} puan`, q.kotu < 0 ? 'dn' : '', `geçen yılki kadar: ${virgul(s[3], 1)} puan`) : ''}
    ${b.sap && b.sap.length ? `<div class="yol-k"><b>Anket ne kadar tutuyor?</b> ${b.nUst === b.nSap ? `Sonucu belli olan ${b.nSap} anketin hepsinde` : `Sonucu belli olan ${b.nSap} anketin ${b.nUst} tanesinde`} enflasyon beklenenden yüksek çıktı.${typeof THV === 'function' && THV() ? (() => { const q = THV().L.enf.H.find((x) => x.ad === '12'); return q ? ` 2003'ten beri tutulan ${q.g.n} anketin tamamında bu oran %${q.dus}.` : ''; })() : ''}</div><div class="nb-t h"><span></span><span>Beklenen</span><span>Olan</span><span>Fark</span></div>${b.sap.map((x) => `<div class="nb-t"><span>${AY3[Number(x[0].slice(5)) - 1]} ${x[0].slice(0, 4)}</span><span>%${virgul(x[1], 1)}</span><span>%${virgul(x[2], 1)}</span><b>${isa(x[3])}</b></div>`).join('')}` : ''}
    <p class="note">Faizler brüt; stopaj ve fon gideri düşülmedi. Kural bunu kullanmaz: para, açıklanmış enflasyona göre karar verir.</p>`;
  return `<button class="nb gs-b" ${kt('beklenti', 'Beklenen reel faiz', ic)}><span class="yol-m"><span class="nb-s">Önümüzdeki 12 ay</span><span class="nb-a">anket: enflasyon %${virgul(b.enf12, 1)}${q.kotu !== null ? `; şaşarsa ${isa(q.kotu)}` : ''}</span></span><b class="nb-d ${q.r < 0 ? 'dn' : 'up'}">≈ ${isa(q.r)}</b></button>`;
}
