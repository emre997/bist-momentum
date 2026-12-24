/* Güven işareti, üç satırlık anlatım ve sektör beklentisi. Hiçbiri kararı etkilemez.
   Güven: data.json → nabiz.on.guven (motor: ongoru.py, ölçüt EK 31); sektör: data.json → harita.bek (motor: sektor_beklenti.py), nedenleri sektor_neden.json.
   app.js'ten sonra, nabiz.js ve grafik.js'ten önce yüklenir. */
'use strict';

/* ---------- güven işareti: «bu hesap geçmişte tuttu mu?» (yön söylemez, bu yüzden yeşil ya da kırmızı değil) ---------- */
const GV_AD = { 3: 'güvenilir', 2: 'orta', 1: 'zayıf' };
const gvIsaret = (lv, yazi = true) => (GV_AD[lv] ? `<span class="gv gv${lv}"${yazi ? '' : ` role="img" aria-label="güven: ${GV_AD[lv]}"`}><i></i><i></i><i></i>${yazi ? GV_AD[lv] : ''}</span>` : '');
const gvAl = (k) => (((D && D.nabiz && D.nabiz.on) || {}).guven || {})[k] || null;
function gvGenel(L) { // bir sorunun sütunları: çoğunluğun seviyesi, eşitlikte düşük olan
  const s = {}; L.forEach((g) => { s[g.lv] = (s[g.lv] || 0) + 1; }); return Number(Object.keys(s).sort((a, b) => s[b] - s[a] || a - b)[0]);
}
function gvYakin(k, g) { // son iki yıl satırı: aralıkta kaçı tuttu, ihtimalde ne dendi ne oldu
  const y = g.y; if (!y) return 'Son iki yıl: ölçmeye yetecek örnek yok';
  if (y.length === 3) return `Son iki yıl: ${y[1]} aralığın ${y[0]} tanesi tuttu${g.q[2] ? '' : ', en az %70 gerekiyordu'}`;
  const [d, o, n, ok] = y; if (o === null) return `Son iki yıl: bugünkü gibi ${n ? `yalnız ${n} ay` : 'hiç ay'} yok${n ? ' var' : ''}`.replace(/ yok var$/, ' var');
  return `Son iki yıl: %${d} dendi, %${o} oldu${ok ? '' : ', fark 15 puanı aşıyor'} (${n} ${/^i/.test(k) ? 'hafta' : 'ay'})`;
}
function gvMadde(k, g) {
  const n = g.n >= 80 ? `${g.n}'den çok` : String(g.n);
  return [[g.q[0], g.r ? (g.q[0] ? 'Bugünkü faiz düzeninde normalden en az 10 puan ayrılıyor' : 'Bugünkü faiz düzeninde normale yakın: fark 10 puanın altında') : g.q[0] ? 'Sonuçlara bakmadan koyduğum sınavı geçti' : /^gec/.test(k) ? 'Ayarı sınanamadı' : 'Sınavı tam geçemedi'], [g.q[1], g.q[1] ? `Yeterince örnek var: ${n} ayrı dönem` : `Örnek az: ${n} ayrı dönem, en az 8 gerekiyordu`], [g.q[2], gvYakin(k, g)]]
    .map(([ok, t]) => `<div class="gv-m${ok ? ' ok' : ''}"><i></i><span>${t}</span></div>`).join('');
}
const GV_NOT = '<div class="note" style="margin-top:9px">İşaret «yükselir» demek değildir; bu hesabın geçmişte tutup tutmadığını söyler. Yeni sonuçlar geldikçe kendiliğinden yükselir ya da düşer.</div>';
function gvBlok(keys, adlar) { // { im: başlıktaki işaret, kol: sütunların kendi işaretleri, ic: kutudaki açıklama }
  const L = (keys || []).map((k, i) => ({ k, g: gvAl(k), ad: adlar && adlar[i] })).filter((x) => x.g); if (!L.length) return { im: '', kol: [], ic: '' };
  const lv = gvGenel(L.map((x) => x.g)), ana = L.find((x) => x.g.lv === lv), fark = L.filter((x) => x.g.lv !== lv);
  return { im: gvIsaret(lv), kol: (keys || []).map((k) => { const g = gvAl(k); return g && fark.length && g.lv !== lv ? gvIsaret(g.lv) : ''; }),
    ic: `<div class="gv-k"><h4>Ne kadar güvenilir? ${gvIsaret(lv)}</h4>${gvMadde(ana.k, ana.g)}${fark.map((x) => `<h4>${x.ad || ''} ${gvIsaret(x.g.lv)}</h4>${gvMadde(x.k, x.g)}`).join('')}${GV_NOT}</div>` };
}
const gvBas = (soru, im) => (im ? `<span class="nb-ss"><span class="nb-s">${soru}</span>${im}</span>` : `<span class="nb-s">${soru}</span>`);

/* ---------- üç satırlık anlatım ---------- */
const ucSatir = (ne, neden, ben) => `<div class="uc">${[['Ne oluyor?', ne, 'ne'], ['Neden?', neden, ''], ['Benim için ne demek?', ben, '']].filter((x) => x[1]).map(([s, t, c]) => `<p${c ? ` class="${c}"` : ''}><b>${s}</b>${t}</p>`).join('')}</div>`;
function anDurum() { // senin durumun: elde hisse var mı, boştaki para nerede, bekleyen iş var mı
  const p = pfOku(), V = degerleme(p); let is = 0; try { const P = plan(p, V); is = P.satis.length + P.azalt.length + P.alis.length + (P.transfer ? 1 : 0); } catch (e) { /* karar verisi eksik */ }
  const altin = V.altin > 0.5, ppf = V.ppf > 0.5;
  return { n: p.holdings.length, is, yer: altin && ppf ? "paran PPF ve altında" : altin ? 'paran altında' : ppf ? "paran PPF'de" : `boştaki paranın yeri ${altinSecimi() === 'ALTIN' ? 'altın' : 'PPF'}`, gun: D.nextMonthEnd ? kisaTarih(D.nextMonthEnd) : 'ay sonu' };
}
const anIs = (S) => (S.is ? `Bugün ekranında bekleyen ${S.is} işin var.` : `Şimdi yapman gereken bir şey yok; sıradaki karar ${S.gun}.`);
function anBorsa() {
  const S = anDurum(), ok = D.market.ok; if (!ok) return S.n ? `Elinde ${S.n} hisse var, yeni hisse alınmıyor. ${S.gun} kapanışında borsa hâlâ zayıfsa hepsi satılır. ${S.is ? anIs(S) : ''}`.trim() : `Yeni hisse almıyorsun, ${S.yer}. ${anIs(S)}`;
  return S.n ? `Elindeki ${S.n} hisse duruyor. ${anIs(S)}` : `Hisse alımı açık. ${anIs(S)}`;
}
function anBorsaNeden() { // dönemin haberi + faizin yönü + yabancı
  const R = D.donem && D.donem.borsa, N = R && R.now, ne = !D.market.ok && N && typeof dnBul === 'function' ? dnBul(DN_BORSA, N.s) : null, O = nbOn().borsa, B = D.nabiz && D.nabiz.yab, L = [];
  if (O && O.faiz && O.faiz.once !== null) { const f = O.faiz.v - O.faiz.once; L.push(`Faiz 6 ayda %${nf(0).format(O.faiz.once)}'${kyEk(Math.round(O.faiz.once))} %${nf(0).format(O.faiz.v)}'${kyEkE(Math.round(O.faiz.v))} ${f >= 1 ? 'çıktı, para PPF ve mevduatta kalıyor' : f <= -1 ? 'indi, borsanın rakibi zayıflıyor' : 'geldi, belirgin değişmedi'}.`); }
  if (B) L.push(`Yabancı son 4 haftada ${B.d4 > 100 ? 'alıyor' : B.d4 < -100 ? 'satıyor' : 'kararsız'}.`);
  return `${ne ? `Dönemi başlatan: ${ne[1].toLocaleLowerCase('tr').replace(/^abd/, 'ABD')}. ` : ''}${L.join(' ')}`;
}
/* sayıya gelen ekler: %32'den, %37'ye */
const kyEk = (n) => { const s = n % 10, o = Math.floor(n / 10) % 10; return s ? ['', 'den', 'den', 'ten', 'ten', 'ten', 'dan', 'den', 'den', 'dan'][s] : o ? ['', 'dan', 'den', 'dan', 'tan', 'den', 'tan', 'ten', 'den', 'dan'][o] : n % 1000 ? 'den' : 'dan'; };
const kyEkE = (n) => { const s = n % 10, o = Math.floor(n / 10) % 10; return s ? ['', 'e', 'ye', 'e', 'e', 'e', 'ya', 'ye', 'e', 'a'][s] : o ? ['', 'a', 'ye', 'a', 'a', 'ye', 'a', 'e', 'e', 'a'][o] : n ? 'e' : 'a'; };

/* ---------- önümüzdeki 3 ayın sektörleri ---------- */
let SN = null;
const snUygula = (x) => { if (!(x && x.t && x.s && typeof x.s === 'object')) return false; SN = x; return true; };
snUygula(store.get('sektorNeden', null));
fetch('sektor_neden.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x && (!SN || x.t !== SN.t || x.d !== SN.d || JSON.stringify(x.s) !== JSON.stringify(SN.s)) && snUygula(x)) { store.set('sektorNeden', x, true); if (window.BM_CIZ && !document.querySelector('#bk') && /^#liste/.test(location.hash)) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });
function skYenileme() { // sıralama ayın ortasında ve sonunda, dönemin son iş günü kapanışında yenilenir
  const b = parseIso(D.dataDate), son = (y, m, g) => { const d = new Date(y, m, g); while (!isGunu(d)) d.setDate(d.getDate() - 1); return iso(d); };
  return [son(b.getFullYear(), b.getMonth(), 15), son(b.getFullYear(), b.getMonth() + 1, 0), son(b.getFullYear(), b.getMonth() + 1, 15)].find((x) => x > D.dataDate) || '';
}
function skKutu(B) {
  const K = B.kar, y = (a, b) => (b ? Math.round(a / b * 100) : 0), g = K.g, c = K.c, say = (z) => `${bks('Öne geçmesi beklenen', `%${y(z[0], z[1])}`, '', `${z[1]} tahminin ${z[0]} tanesi piyasayı geçti`)}${bks('Geride kalması beklenen', `%${y(z[2], z[3])}`, '', `${z[3]} tahminin ${z[2]} tanesi yine de piyasayı geçti`)}`;
  const ad = (L) => L.map(([k, v]) => `${GR_SEK[k][0]} ${v === null ? '–' : `<b class="${kzSinif(v)}">${grP(v)}</b>`}`).join(', ');
  return `${c[1] || c[3] ? `<h4>Canlı kayıtlar</h4>${say(c)}` : `<p>Canlı kayıt ${kisaTarih(B.bas)} ${B.bas.slice(0, 4)} günü başladı. Her sıralamanın sonucu 3 ay sonra yazılır ve değiştirilmez.</p>`}<h4>Geriye dönük, son iki yıl</h4>${say(g)}
    <div class="yol-k">Yalnız o güne kadarki veriyle yeniden hesaplandı. İki oran birbirinden ne kadar uzaksa sıralama o kadar işe yaramış demektir.</div>
    ${B.gec.length ? `<h4>Son biten sıralamalar</h4>${B.gec.slice().reverse().map(([t, u, a]) => `<div class="yol-k"><b>${grTarih(t)}</b><br>Öne geçer denmişti: ${ad(u)}<br>Geride kalır denmişti: ${ad(a)}</div>`).join('')}<div class="note" style="margin-top:8px">Rakamlar, sektörün sonraki 3 ayda piyasa ortalamasına farkı. ${B.gec.length > 3 ? 'Tek tek bakınca çoğu kez yanılıyor; üstünlük ancak çok sayıda sıralamada görünüyor.' : ''}</div>` : ''}`;
}
function sektorBeklenti() {
  const B = D.harita && D.harita.bek; if (!B || !B.u || !(B.u.length + B.a.length)) return '';
  const g = B.gv || { q: [1, 1, 1], lv: 1 }, zayif = !B.guc, once = B.once || { u: [], a: [] }, uyar = SN && SN.d === B.d;
  const gvi = `<div class="gv-k"><h4>Ne kadar güvenilir? ${gvIsaret(g.lv)}</h4>${[[g.q[0], 'Önceden konan sınavın sınırında, geçti saymıyorum: 2010\'dan beri öne geçer denenlerin %52\'si, geride kalır denenlerin %44\'ü piyasayı geçti'], [g.q[1], 'Yeterince örnek var: 60\'tan çok ayrı üç aylık dönem'], [g.q[2], `Son iki yıl: %${Math.round(B.kar.y[0] / Math.max(1, B.kar.y[1]) * 100)} ve %${Math.round(B.kar.y[2] / Math.max(1, B.kar.y[3]) * 100)}`], ...(zayif ? [[0, 'Borsa zayıfken fark küçülüyor: %52\'ye %47. Bu yüzden borsa zayıfken işaret hep zayıf']] : [])].map(([ok, t]) => `<div class="gv-m${ok ? ' ok' : ''}"><i></i><span>${t}</span></div>`).join('')}${GV_NOT}</div>`;
  const nas = `<p>Son 6 ayda piyasa ortalamasını en çok geçen üç sektör «öne geçmesi beklenen», en çok geride kalan üçü «geride kalması beklenen» olur. Bakılan süre önümüzdeki 3 ay.</p><p>«Öne geçmek» yükselmek değildir: piyasa düşerken daha az düşen sektör de öne geçmiş sayılır.</p><p>Sıralama ayın ortasında ve sonunda yenilenir. Nedenleri ben haberlerden yazarım; sıralamayı değiştirmezler.</p><p>Hacimde ilk 200 hisse, sektör içinde her hisse eşit ağırlıkta. İçinde en az 8 hisse olan sektörlere bakılır; Sağlık, Telekom ve Petrol bu yüzden listeye girmez. Üstteki haritada ise büyük şirketler ağır basar, bu yüzden rakamlar farklı çıkabilir.</p>${gvi}<p style="margin-top:9px">Yalnız bilgidir, hisse listesini değiştirmez. Yatırım tavsiyesi değildir.</p>`;
  const satir = (y) => ([k, v]) => { const m = SN && SN.s[k] && SN.s[k].y === y ? SN.s[k] : null, yeni = !(y > 0 ? once.u : once.a).includes(k);
    return `<div class="sk"><div class="sk-b"><b>${GR_SEK[k][0]}</b>${yeni ? '<em>yeni</em>' : ''}<span>6 ayda piyasaya göre <strong class="${kzSinif(v)}">${grP(v)}</strong></span></div><p>${m ? `${m.m}${m.u ? ` <a class="dn-l" href="${esc(m.u)}" target="_blank" rel="noopener">kaynak</a>` : ''}` : 'Nedeni henüz yazılmadı; sıralama yenilenince birkaç gün içinde eklenir.'}</p></div>`; };
  const y = skYenileme(), K = B.kar.y;
  return `<div class="sk-c"><div class="sk-h"><h3>Önümüzdeki 3 ay</h3>${gvIsaret(g.lv)}${bi('skbek', 'Sektör beklentisi', nas)}</div>
    ${B.u.length ? `<h4 class="sk-g y">Öne geçmesi beklenen</h4>${B.u.map(satir(1)).join('')}` : ''}${B.a.length ? `<h4 class="sk-g a">Geride kalması beklenen</h4>${B.a.map(satir(-1)).join('')}` : ''}
    <button class="nb-on nb-kr" ${kt('skkarne', 'Tahminler tutuyor mu?', () => skKutu(B))}><span class="nb-s">Tahminler tutuyor mu?</span><span class="nb-a">Son iki yılda piyasayı geçenler: öne geçer denenlerde %${Math.round(K[0] / Math.max(1, K[1]) * 100)}, geride kalır denenlerde %${Math.round(K[2] / Math.max(1, K[3]) * 100)}.</span></button>
    <div class="note">Sıralama ${kisaTarih(B.t)}${SN ? `, nedenler ${kisaTarih(SN.t)}${uyar ? '' : ' tarihli, yenisi bekleniyor'}` : ''}.${y ? ` ${kisaTarih(y)} akşamı yenilenir.` : ''}</div></div>`;
}
