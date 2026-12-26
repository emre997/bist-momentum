/* Sistem geçmişi (#gecmis): getirisi, yanlış çıkan kararları, tutmayan tahminler ve uygulamanın düzelttiği tespitler; hepsi nedeniyle.
   Veri: gecmis.json ve yanilgi.json. Ayın 1'i ve 16'sında sinav/gecmis_yenile.py yeniden hesaplar; açıklamalar (A) ve düzeltmeler (D) elle yazılır.
   Yalnız gösterir; listeyi, kararları ve emirleri değiştirmez. rapor.js, kriz.js ve defter.js'ten sonra yüklenir. */
'use strict';

let YG = null, YG_SEC = -1; // YG: yanilgi.json; YG_SEC: çizgide seçili karar
const ygUygula = (x) => { if (!x || !Array.isArray(x.S) || !x.S.length || !Array.isArray(x.L) || !Array.isArray(x.D) || !Array.isArray(x.N)) return false; YG = x; return true; };
ygUygula(store.get('yanilgi', null));
const ygYukle = () => fetch('yanilgi.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { const eski = YG && JSON.stringify(YG); if (x && ygUygula(x)) { store.set('yanilgi', x, true); if (JSON.stringify(x) !== eski && window.BM_CIZ && !document.querySelector('#bk') && /^(#(bugun|gecmis|portfoy)(\/|$)|$)/.test(location.hash)) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });
ygYukle();

const ygP = (x) => (Math.abs(x) < 0.05 ? '0' : `${x > 0 ? '+' : '−'}${nf(1).format(Math.abs(x))}`), ygR = (x) => (Math.abs(x) < 0.05 ? 'sub' : x > 0 ? 'up' : 'dn');
const ygY = (x) => (Math.abs(x) < 0.05 ? '%0' : pct(x)), ygArasi = (a, b) => `${a.slice(0, 4) === b.slice(0, 4) ? kisaTarih(a) : trTarih(a)} – ${trTarih(b)}`;
const YG_AD = { b: ['Borsa toptan düştü', 'borsanın toptan düşmesi'], h: ['Seçtiği hisseler düştü', 'seçilen hisselerin kötü gitmesi'], a: ['Para altındaydı, altın düştü', 'altının düşmesi'], z: ['Beklerken borsa yükseldi', ''] };
const YG_NE = {
  b: ['Karar günü borsa güçlüydü, sonra borsanın tamamı düştü. Kural ani düşüşü önceden göremez; hisseleri satış sinyali verene ya da ay sonuna kadar taşır.', 'Düşüş günü hemen satmak, vadeli işlemle korunmak, ABD borsasına ya da yabancının satışına bakmak ayrı ayrı sınandı. Hiçbiri sınavı geçmedi: düşüşlerin çoğu kısa sürüyor, erken çıkan toparlanmayı kaçırıyor.'],
  h: ['Borsa o kadar düşmedi ama alınan hisseler ondan kötü gitti. Çok hızlı yükselen hisse çoğu zaman ani döner; tabana kilitlenirse satış emri de gerçekleşmez.', ''],
  a: ['Hisseye girmeyen para altın fonundaydı. Kural altını, 12 ayda PPF’yi en az 5 puan geçince ya da faiz enflasyonun altındayken seçer. Bu yüzden altını bazen tepeye yakın alır ve ilk düşüşü yer.', 'Altından daha çabuk çıkmanın yolları sınandı: daha kısa süreye bakmak, altının kendi eğilimi, ABD faizi. Hiçbiri sınavı geçmedi.'],
  z: ['Borsa zayıf sayıldığı için hisse alınmadı, ama BIST100 o sürede boştaki paradan çok kazandırdı. 200 günlük ortalama yavaştır; dipten ilk sıçramayı kaçırır.', 'Dipten daha erken girmenin üç yolu sınandı, üçü de getiriyi düşürdü.'],
};
const ygBag = (u) => (u ? ` <a class="dn-l" href="${esc(u)}" target="_blank" rel="noopener">kaynak</a>` : '');
const ygBos = () => '<div class="card"><div class="small sub">Bu bölüm yükleniyor. İnternet bağlantın yoksa bağlanınca gelir.</div></div>';

/* ---------- Kararlar: bir kararın kutusu ---------- */
const ygAna = (x) => (x.f < 0 ? [['b', x.b], ['h', x.h], ['a', x.a]].sort((p, q) => p[1] - q[1])[0][0] : '');
function ygHukum(x, suren) { // [söz, renk]
  if (suren) return ['sürüyor', 'sub']; if (x.f <= -0.5) return ['yanlış', 'dn']; if (x.f >= 0.5) return ['doğru', 'up'];
  if (!x.g) return x.xu - x.bos > 0.5 ? ['kaçırdı', 'am'] : ['doğru', 'up']; return ['başa baş', 'sub'];
}
function ygKisa(x) { // satırın altındaki tek cümle: ne oldu?
  const n = ygAna(x), kil = (x.k || []).filter((q) => q[2]), alt = x.al ? 'altında' : "PPF'de";
  if (x.f > -0.5) return x.g ? `Borsa güçlü dedi; sistem ${ygY(x.sis)}` : `Borsa zayıf dedi, para ${alt} bekledi`;
  if (kil.length) return `${kil.map((q) => q[0]).join(', ')} tabana kilitlendi`; if (n === 'a') return `Para altındaydı, altın fonu ${ygY(x.bos)}`; if (n === 'b') return `BIST100 ${ygY(x.xu)}`;
  return `${(x.k || []).slice(0, 2).map((q) => q[0]).join(' ve ')} düştü`;
}
function ygUyari(x) { // bugünkü uyarılar o gün ne derdi?
  const u = x.u || {}, K = (x.k || []).map((q) => q[0]), n = ygAna(x), L = []; if (x.f > -0.5) return '';
  if (K.length && (n === 'h' || (x.k || []).some((q) => q[2]))) {
    const iki = u[2] || [], uc = u[3] || []; L.push(iki.length ? `Kilit uyarısı ${iki.join(' ve ')} alınırken yanardı.` : 'Kilit uyarısı bu hisselerin hiçbirinde yanmazdı.'); L.push(uc.length ? `3 kat önlemi ${uc.length === K.length && K.length > 1 ? 'hepsini' : uc.join(' ve ')} eler, hiç almazdı.` : '3 kat önlemi de bunları elemezdi.');
  }
  if (x.i) { const g = Math.round((parseIso(x.t) - parseIso(x.i)) / 864e5), q = typeof KRZ_G !== 'undefined' && KRZ_G && KRZ_G.ikaz.find((o) => o[0] === x.i), tur = q ? ` (${q[1].map((i) => KRZ_T[i][0].toLocaleLowerCase('tr')).join(', ')})` : ''; L.push(g >= 0 ? `Kriz nöbeti karardan ${g ? `${g} gün önce` : 'aynı gün'} ikaz vermiş olurdu${tur}.` : `Kriz nöbeti karardan ${-g} gün sonra ikaz verirdi${tur}.`); } else if (n === 'b') L.push('Kriz nöbeti o günlerde ikaz vermezdi.');
  return L.length ? `<div class="yol-k"><b>Bugünkü uyarılar o gün ne derdi?</b> ${L.join(' ')}</div>` : '';
}
function ygKararIc(x, suren) {
  const A = YG.A[x.t], M = Math.round((x.f - x.b - x.h - x.a) * 10) / 10, yanlis = x.f <= -0.5, n = ygAna(x), ol = OL.filter((o) => o.k !== 'karar' && o.t > x.t && o.t <= x.s && (n === 'a' ? /[ad]/ : /b/).test(o.y)).slice(0, 3);
  const dedi = x.g ? `Borsa güçlü: listedeki hisseleri al ya da tut.${x.al ? ' Boştaki para altın fonunda.' : ''}` : `Borsa zayıf: hisseleri sat, para ${x.al ? 'altın fonunda' : "PPF'de"} beklesin.${x.e ? ` Borsa ${gunEk(x.e, 'de')} güçlendi, ertesi gün yeniden hisse alındı.` : ''}`;
  return `<div class="yol-k"><b>Ne dedi?</b> ${dedi}</div><div class="yol-k"><b>${suren ? 'Şimdiye kadar ne oldu?' : 'Ne oldu?'}</b> ${ygArasi(x.t, x.s)}</div>
    ${bks('Sistem', ygY(x.sis), ygR(x.sis), x.c !== undefined && Math.abs(x.c - x.sis) >= 0.5 ? `canlı denemede ${ygY(x.c)}` : '')}${bks('PPF', ygY(x.ppf), ygR(x.ppf))}${bks('BIST100', ygY(x.xu), ygR(x.xu))}
    ${Math.abs(x.f) >= 0.5 ? `<h4>PPF ile fark nereden geldi? <small>puan</small></h4>${[['Borsanın gidişi', x.b], ['Seçtiği hisseler', x.h, (x.k || []).filter((q) => q[1] <= -0.5).map((q) => `${q[0]} ${ygP(q[1])}${q[2] ? `, ${q[2]} iş günü satılamadı` : ''}`).join('; ')], ['Altın', x.a], ['Masraf ve küsur', M]].filter((q) => Math.abs(q[1]) >= 0.1).map((q) => bks(q[0], ygP(q[1]), ygR(q[1]), q[2] && q[1] < 0 ? q[2] : '')).join('')}${bks('Toplam', ygP(x.f), ygR(x.f))}` : ''}
    ${yanlis ? `<div class="yol-k"><b>Neden yanıldı?</b> ${A ? `${esc(A.m)}${ygBag(A.u)}` : `${YG_NE[n][0]}`}</div>` : !x.g && !suren && x.xu - x.bos > 0.5 ? `<div class="yol-k"><b>Neden kaçırdı?</b> ${YG_NE.z[0]}</div>` : ''}
    ${yanlis && ol.length && !(A && A.u) ? `<div class="yol-k"><b>O günlerde</b></div>${ol.map((o) => `<p class="yg-o"><b>${kisaTarih(o.t)}:</b> ${o.ad}. ${o.m}${ygBag(o.u)}</p>`).join('')}` : ''}${ygUyari(x)}
    <p class="note">Kuralın geçmişe uygulanması, işlem başına %0,2 masrafla. Fark, parası PPF’de duran birine göre.</p>`;
}
const ygKutu = (x, suren, on = 'k') => kt(`yg_${on}${x.t}`, `${trTarih(x.t)} kararı`, () => ygKararIc(x, suren));
function ygSatir(x, suren, on) { const [s, c] = ygHukum(x, suren); return `<button class="nb-oz yg-r" ${ygKutu(x, suren, on)}><span><b>${trTarih(x.t)}</b><small>${ygKisa(x)}</small></span><span><b class="${Math.abs(x.f) < 0.5 ? 'sub' : ygR(x.f)}">${ygP(x.f)}</b><small class="${c}">${s}</small></span></button>`; }

/* ---------- Kararlar: bütün kararlar tek çizgide ---------- */
const YGC = { W: 340, H: 124 };
function ygCizgi() {
  const S = YG.S, n = S.length, w = YGC.W / n, hi = Math.max(10, ...S.map((q) => q[1])), lo = Math.min(-10, ...S.map((q) => q[1])), k = YGC.H / (hi - lo), z = hi * k; if (YG_SEC >= n) YG_SEC = -1;
  const y0 = Number(S[0][0].slice(0, 4)) + (S[0][0].slice(5, 7) === '12' ? 1 : 0), son = Number(S[n - 1][0].slice(0, 4)), yil = []; for (let y = y0; y <= son; y += 4) { const i = S.findIndex((q) => q[0] >= `${y - 1}-12-15`); if (i >= 0) yil.push([y, i * w]); }
  return `<svg class="yg-c" data-act="ygKarar" viewBox="0 0 ${YGC.W} ${YGC.H + 18}" width="100%" role="img" aria-label="${n} kararın PPF'ye göre sonucu: yukarı iyi, aşağı kötü">
    ${S.map(([, f], i) => `<rect data-i="${i}" class="${f >= 0 ? 'u' : 'd'}${i === YG_SEC ? ' on' : ''}" x="${(i * w + 0.15).toFixed(2)}" width="${(w - 0.3).toFixed(2)}" y="${(f >= 0 ? z - Math.max(0.8, f * k) : z).toFixed(1)}" height="${Math.max(0.8, Math.abs(f) * k).toFixed(1)}"/>`).join('')}
    <line x1="0" x2="${YGC.W}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}"/><text class="eks" x="0" y="11">PPF'den iyi</text><text class="eks" x="0" y="${YGC.H - 3}">PPF'den kötü</text>${yil.map(([y, x], i) => `<text class="eks" x="${x.toFixed(1)}" y="${YGC.H + 15}" text-anchor="${i === 0 ? 'start' : x > YGC.W - 20 ? 'end' : 'middle'}">${y}</text>`).join('')}</svg>
    <div class="fk-sec" id="ygSec" role="status">${ygSecYazi()}</div>`;
}
function ygSecYazi() {
  const q = YG.S[YG_SEC]; if (!q) return '<b>Bir çubuğa dokun, o kararın sonucu burada çıksın.</b><small>Her çubuk, bir karardan sonrakine kadar geçen süre.</small>';
  const suren = YG.suren && YG_SEC === YG.S.length - 1; return `<b>${trTarih(q[0])} kararı</b><span>PPF'ye göre <b class="${ygR(q[1])}">${ygP(q[1])}</b> puan</span><small>${suren ? 'Bu karar sürüyor.' : q[2] ? `Asıl neden: ${YG_AD[q[2]][1]}.` : q[1] >= 0.5 ? 'Doğru çıktı.' : 'Başa baş.'}</small>`;
}
document.addEventListener('click', (e) => {
  const s = e.target.closest && e.target.closest('[data-act="ygKarar"]'); if (!s || !YG) return; const r = s.getBoundingClientRect(); YG_SEC = Math.max(0, Math.min(YG.S.length - 1, Math.floor((e.clientX - r.left) / r.width * YG.S.length)));
  s.querySelectorAll('rect.on').forEach((x) => x.classList.remove('on')); const b = s.querySelector(`rect[data-i="${YG_SEC}"]`); if (b) b.classList.add('on'); document.getElementById('ygSec').innerHTML = ygSecYazi();
});

function ygNedenIc(k) { // bir nedenin kutusu: ne oluyor, en kötüleri, çaresi arandı mı
  const x = YG.N.find((q) => q.k === k), al = YG.al, [ne, ders] = YG_NE[k], S = YG.S.filter((q) => q[2] === k).sort((p, q) => p[1] - q[1]).slice(0, 5), h = `<p>${ne}</p>`, care = `<div class="yol-k"><b>Çaresi arandı mı?</b> ${ders}</div>`;
  if (k === 'z') return `${h}${bks('Borsa öne geçti', `${x.n} kez`, '', `ortalama ${nf(1).format(x.ort)} puan kaçtı`)}${bks('Borsa geride kaldı', `${x.top - x.n} kez`, '', `ortalama ${nf(1).format(Math.abs(x.kor))} puan korundu`)}${care}`;
  const kotu = `<h4>En kötü kararlar <small>PPF'ye göre puan</small></h4>${S.map((q) => bks(trTarih(q[0]), ygP(q[1]), 'dn')).join('')}`;
  if (k !== 'h') return `${h}${kotu}${care}${k === 'b' ? `<div class="yol-k"><b>Kriz nöbeti ne derdi?</b> ${ygKrizSoz()}</div>` : ''}`;
  const H = (YG.H || []).map((q) => bks(q[0], ygY(q[3]), 'dn', [`${trTarih(q[1])} alımı`, q[4] ? `${q[4]} iş günü satılamadı` : '', q[5] === 2 ? 'bugün kilit uyarısı yanardı' : q[5] ? '3 kat önlemi elerdi' : ''].filter(Boolean).join('; '))).join('');
  return `${h}${kotu}<h4>En pahalı hisseler <small>alıştan satışa</small></h4>${H}<div class="yol-k"><b>Kural bunu nasıl sınırlıyor?</b> ${nf(0).format(al.n)} alımın ${nf(0).format(al.y)} tanesi PPF’yi geçemedi. Ama yanlış alımı ortanca ${al.gun[0]}, doğru alımı ${al.gun[1]} iş günü tutuyor: kaybedeni erken bırakıp kazananı taşıyor.</div><div class="yol-k"><b>Ne değişti?</b> Alış satırında artık kilit uyarısı var. 3 kat önlemi 31 Aralık 2026’da parasız denemeye ${D.shadow && D.shadow.started ? 'girdi' : 'giriyor'}.</div>`;
}
const ygKrizSoz = () => { const [[n1, y1], [n2, y2]] = YG.uy.kriz; return `Son 45 günde ikaz varken verilen ${n1} «borsa güçlü» kararının ${y1} tanesi, ikaz yokken verilen ${n2} kararın ${y2} tanesi yanlış çıktı. İkaz yanılma payını artırıyor, ama alımı durduracak kadar değil.`; };

function ygUyarilar() { // güncellemelerle gelen uyarılar geçmişte yanlış kararı ayırır mıydı?
  const U = YG.uy, al = YG.al, p = (q) => Math.round(q.y / q.n * 100), n = p(al), K = U.kriz.map(([a, b]) => Math.round(b / a * 100));
  const satir = (id, ad, ne, v, norm, ic) => `<button class="nb-ar yg-u" ${kt('ygu_' + id, ad, ic)}><span>${ad}<small>${ne}</small></span><b>%${v}</b>${ihNk(v, v, norm)}</button>`;
  const uyar = '<p class="note">Bu sınırlar 2026’da üç hisse kilitlendikten sonra seçildi; geçmişe bakınca iyi görünmesi kanıt sayılmaz. Asıl sınav parasız deneme.</p>';
  return `<div class="card">${kb('Yeni uyarılar geçmişte işe yarar mıydı?', { i: bi('ygUyari', 'Yeni uyarılar', '<p>Güncellemelerle gelen üç uyarı, 2010’dan beri verilmiş kararlara geri dönüp uygulandı. On nokta, uyarı varken yapılan alımların ya da kararların yüzde kaçının yanlış çıktığını gösterir; gri çizgi uyarı yokken ya da genelde ne olduğunu.</p><p>Uyarı ne kadar işe yarıyorsa noktalar gri çizginin o kadar sağına geçer.</p>') })}
    <p class="fk-p">Uyarı yanınca yanlış çıkma payı. Gri çizgi normalini gösterir.</p>
    ${satir('kilit', 'Kilit uyarısı', `${U.kilit.n} alımın ${U.kilit.y} tanesi`, p(U.kilit), n, `<p>Hisse BIST100’ün 3 katından çok yükselmiş, günlerin %65’inden çoğunda artmış ya da çizgisi fazla düzgünse işaret alır. İki işaret birden yanınca alış satırında uyarı çıkar.</p>${bks('Uyarı yanardı', `${U.kilit.n} alım`)}${bks('PPF’yi geçemedi', `${U.kilit.y}`, 'dn')}${bks('Tabana kilitlendi', `${U.kilit.kil}`, 'dn')}${bks('2 puandan çok kazandırdı', `${U.kilit.iyi}`, 'up')}<div class="yol-k">${al.kil - U.kilit.kil > 0 ? `2010’dan beri kilitlenen ${al.kil} hissenin ${al.kil - U.kilit.kil} tanesinde uyarı yanmazdı.` : `Kâr şartıyla 2010’dan beri alınan hisselerden yalnız ${al.kil} tanesi kilitlenirdi; uyarı onda yanardı.`} Az örnek var.</div>${uyar}`)}
    ${satir('kat3', '3 kat önlemi', `${U.kat3.n} alımın ${U.kat3.y} tanesi; parasız denemede`, p(U.kat3), n, `<p>Son bir yılda BIST100’e göre 3 kattan çok değerlenen hisse hiç alınmaz.</p>${bks('Elenirdi', `${U.kat3.n} alım`)}${bks('PPF’yi geçemeyen', `${U.kat3.y}`, 'dn')}${bks('Tabana kilitlenen', `${U.kat3.kil}`, 'dn', `2010’dan beri kilitlenenlerin toplamı ${al.kil}`)}${bks('2 puandan çok kazandıran', `${U.kat3.iyi}`, 'up', 'bunlar da kaçardı')}<div class="yol-k">Kilitlenmeyi önler, karşılığında bazı büyük kazananları da kaçırır. Bu yüzden önce en az 12 ay parasız deneniyor.</div>${uyar}<a class="lnk" href="#liste/hisse">Parasız denemeye git</a>`)}
    ${satir('kriz', 'Kriz nöbeti', `ikaz varken ${U.kriz[0][0]} kararın ${U.kriz[0][1]} tanesi`, K[0], K[1], `<p>${ygKrizSoz()}</p><div class="yol-k">İkaz «sat» demek değildir: ikazdan sonraki 3 ayda borsa kabaca yarı yarıya yükseldi ya da düştü.</div><a class="lnk" href="#kriz/karne">Kriz ikazlarının karnesi</a>`)}</div>`;
}

function ygKararlar() {
  if (!YG) return ygBos(); const [n, y] = YG.n, [art, ek] = YG.ort, N = YG.N.filter((q) => q.k !== 'z'), en = N.slice().sort((p, q) => q.n - p.n), z = YG.N.find((q) => q.k === 'z'), on = Math.round(y / n * 10);
  const nas = '<p>Her karar günü sistem üç şey söyler: borsa güçlü mü, hangi hisseler, boştaki para nerede dursun. Sonuç bir sonraki karar gününe kadar ölçülür ve parası PPF’de duran biriyle karşılaştırılır.</p><p><b>Yanlış:</b> o sürede PPF daha çok kazandırdı. <b>Asıl neden:</b> farkı en çok büyüten parça; borsanın gidişi, seçilen hisselerin borsaya göre farkı ya da altın.</p><p><b>Kaçırdı:</b> sistem beklerken BIST100 boştaki paradan çok kazandırdı. Zarar değildir, kaçan kazançtır.</p><p>31 Aralık 2026’ya kadarı kuralın geçmişe uygulanmasıdır. Yatırım tavsiyesi değildir.</p>';
  const satir = (q) => `<button class="nb-oz" ${kt('ygn_' + q.k, YG_AD[q.k][0], () => ygNedenIc(q.k))}><span><b>${YG_AD[q.k][0]}</b><small>${q.k === 'z' ? `${q.top} beklemenin ${q.n} tanesinde` : `${q.n} kez; en kötüsü ${kyAy(q.en.slice(0, 7))} kararı`}</small></span><span><b class="${q.k === 'z' ? 'am' : 'dn'}">${q.k === 'z' ? nf(1).format(q.ort) : ygP(q.ort)}</b><small>${q.k === 'z' ? 'puan kaçtı' : 'puan, ortalama'}</small></span></button>`;
  return `<div class="card">${kb('Sistem nerede yanıldı?', { i: bi('ygNasil', 'Nasıl ölçülüyor?', nas), sag: kisaTarih(YG.son) })}${ucSatir(`2010’dan beri ${n} kararın ${y} tanesinde para PPF’de dursaydı daha iyiydi.`, `En sık neden ${YG_AD[en[0].k][1]} (${en[0].n} kez). Sonra ${YG_AD[en[1].k][1]} (${en[1].n}) ve ${YG_AD[en[2].k][1]} (${en[2].n}).`, `10 karardan ${on} tanesinin yanlış çıkması normal. Haklı çıktığında ortalama ${nf(1).format(art)} puan kazandırdı, yanıldığında ${nf(1).format(Math.abs(ek))} puan kaybettirdi.`)}${ygCizgi()}</div>
    <div class="card">${kb('Neden yanıldı?')}${N.map(satir).join('')}${z ? satir(z) : ''}</div>
    <div class="card">${kb('Son kararlar', { sag: 'PPF’ye göre puan' })}${YG.K.map((x, i) => ygSatir(x, YG.suren && i === 0, 'k')).join('')}</div>
    <div class="card">${kb('En pahalı yanılgılar', { sag: 'PPF’ye göre puan' })}${YG.L.map((x) => ygSatir(x, YG.suren && x.t === YG.S[YG.S.length - 1][0], 'l')).join('')}</div>${ygUyarilar()}
    <div class="note ky-alt-not">Geçmişe dönüp bakınca yanlış kolay görünür. Kural bunlara bakılarak değiştirilmez; daha iyisi olabilecek fikirler <a href="#fikir/sinanan">Fikir defteri</a>’nde sınanır.</div>`;
}

/* ---------- Tahminler ---------- */
function ygAralikNeden(k) { // tutmayan haftalar: fiyat aralığın üstüne mi çıktı, altına mı indi?
  const yon = k.ok.map((o, i) => (o === 0 ? (k.v[i] > k.hi[i] ? 1 : -1) : 0)), u = yon.filter((x) => x > 0).length, a = yon.filter((x) => x < 0).length; if (!u && !a) return 'Son bir yılda aralığın dışına çıkmadı.';
  return `Son bir yılda ${u + a} hafta tutmadı: ${[u ? `${u} tanesi hızlı yükselişte` : '', a ? `${a} tanesi sert düşüşte` : ''].filter(Boolean).join(', ')}. Aralık son ayların dalgalanmasından çıkar, ani hareketi önceden göremez.`;
}
function ygTahminOz(K) { // fiyat aralıkları hedefe (%80) yakın mı?
  const y = (L) => { const V = L.filter((k) => k && k.g && k.g[1] >= 12); return V.length ? V.every((k) => nbYuzde(k.g) >= 74) : null; }, b = K ? y([K.b1, K.b3]) : null, a = K ? y([K.a1]) : null;
  if (b === null && a === null) return 'Tahminler tutuyor mu, henüz sayacak kadar kayıt yok.'; if (b !== false && a !== false) return 'Fiyat aralıkları hedefe yakın tuttu, ama sert hareketleri kaçırdı.';
  return b ? 'Borsa aralıkları hedefe yakın tuttu, altınınki geride kaldı.' : a ? 'Altın aralığı hedefe yakın tuttu, borsanınki geride kaldı.' : 'Fiyat aralıkları hedefin gerisinde kaldı: fiyatlar beklenenden çok oynadı.';
}
function ygTahminler() {
  const K = nbOn().karne, B = D.harita && D.harita.bek, L = [], ekle = (ad, git, v, norm, ne, neden) => L.push(`<a class="nb-ar yg-u" href="${git}"><span>${ad}<small>${ne}</small></span><b>%${v}</b>${ihNk(v, v, norm)}<em>${neden}</em></a>`);
  const ar = (k, ad) => { if (k && k.g && k.g[1] >= 12) ekle(ad, '#liste/ongoru', nbYuzde(k.g), 80, `${k.g[1]} haftanın ${k.g[0]} tanesi`, ygAralikNeden(k)); };
  if (K) { ar(K.b1, 'BIST100, 1 ay sonraki aralık'); ar(K.b3, 'BIST100, 3 ay sonraki aralık'); ar(K.a1, 'Gram altın, 1 ay sonraki aralık'); }
  if (B && B.kar && B.kar.y && B.kar.y[1] >= 12) { const y = B.kar.y; ekle('Öne geçmesi beklenen sektörler', '#liste/sektor', Math.round(y[0] / y[1] * 100), 50, `son 2 yılda ${y[1]} tahminin ${y[0]} tanesi`, 'Sıralama son 6 ayın hızına bakar. Hızlı giden sektör döndüğünde yanılır; borsa zayıfken pek işe yaramaz.'); }
  if (typeof KRZ_G !== 'undefined' && KRZ_G && KRZ_G.ikaz.length) { const S = KRZ_G.ikaz.filter((x) => x[3] !== null && x[3] !== undefined), t = S.filter((x) => x[3]).length; if (S.length >= 12) ekle('Kriz ikazları', '#kriz/karne', Math.round(t / S.length * 100), 0, `${S.length} ikazın ${t} tanesi krize döndü`, 'Eşik, krizi başında yakalamak için düşük tutuldu. Bedeli, bir kısmının boşa çıkması.'); }
  if (!L.length) return '<div class="card"><div class="small sub">Tahminlerin karnesi yükleniyor.</div></div>';
  return `<div class="card">${kb('Tahminler ne kadar tuttu?', { i: bi('ygTahmin', 'Tahminlerin karnesi', '<p>Her tahmin, yalnız o güne kadarki veriyle yeniden hesaplanıp sonradan olanla karşılaştırıldı. Canlı kayıt 23 Aralık 2026’da başladı; söylenen değiştirilmez.</p><p>Fiyat aralıklarında hedef %80: on haftanın sekizinde fiyat aralığın içinde kalmalı. Gri çizgi bu hedefi, sektörlerde yazı turayı gösterir.</p>') })}
    ${ucSatir(ygTahminOz(K), 'Hepsi geçmişe bakar; ani haberi ve dönüşü önceden göremez.', 'Tahminleri yön için değil, ne kadar oynayabileceğini görmek için kullan. Alım satım kuralın bunlara bakmaz.')}${L.join('')}${L.length > 1 ? isrt('no', 'hedef ya da yazı tura') : ''}</div>
    <div class="note ky-alt-not">Tutmayan bir tahmin görüşü değiştirecek kadar önemliyse nedeni <a href="#gecmis/duzeltme">Düzeltmeler</a>’e yazılır. Uzmanların yanılma payları <a href="#liste/beklenti">Öngörü</a> ekranında.</div>`;
}

/* ---------- Düzeltmeler ---------- */
const YG_TUR = { eksik: ['Eksik hesap', 'sonucu değiştiren bir şey hesaba katılmamış', 'var(--k-altin)'], donem: ['Yanlış dönem', 'çok kısa ya da bugüne benzemeyen bir geçmişe bakılmış', 'var(--yan)'], veri: ['Yanlış veri', 'veri kaba, gecikmeli ya da yanlış yerden alınmış', 'var(--k-ist)'], kayit: ['Kayıt hatası', 'gün ya da fiyat yanlış yazılmış', 'var(--k-ppf)'], emir: ['Hayali emir', 'gerçekte yapılamayacak bir alım satım yapılmış sayılmış', 'var(--k-usd)'], tahmin: ['Tutmayan tahmin', 'beklenen olmamış', 'var(--mut)'] };
const ygIlk = (m) => { const i = m.search(/[.!?] /); return i < 0 ? m : m.slice(0, i + 1); }; // satırda nedenin yalnız ilk cümlesi
const ygDuzIc = (d) => `<div class="yol-k"><b>Ne diyorduk?</b> ${esc(d.once)}</div><div class="yol-k"><b>Doğrusu</b> ${esc(d.dogru)}</div><div class="yol-k"><b>Neden yanıldık?</b> ${esc(d.neden)}${ygBag(d.u)}</div>${bks('Hatanın türü', YG_TUR[d.k][0], '', YG_TUR[d.k][1])}${bks('Düzeltildi', trTarih(d.t), '', d.v ? `İvme ${d.v}` : '')}${d.g ? `<a class="btn ghost sm" style="margin-top:12px" href="${d.g}">Bugünkü hâlini gör</a>` : ''}`;
function ygDuzeltmeler() {
  if (!YG || !YG.D.length) return ygBos(); const L = YG.D.map((d, i) => [d, i]).sort((p, q) => (p[0].t < q[0].t ? 1 : p[0].t > q[0].t ? -1 : q[1] - p[1])), say = {}; YG.D.forEach((d) => { say[d.k] = (say[d.k] || 0) + 1; }); const T = Object.entries(say).sort((p, q) => q[1] - p[1]), mx = T[0][1], gor = YG_ONCE;
  const satir = ([d, i]) => `<button class="fk-w" ${kt(`ygd_${i}`, esc(d.ad), () => ygDuzIc(d))}><b>${esc(d.ad)}</b><em class="fk-c">${d.t > gor ? 'yeni' : YG_TUR[d.k][0].toLocaleLowerCase('tr')}</em><span class="yg-d"><s>${esc(d.e)}</s><i></i><b>${esc(d.y)}</b></span><small>${esc(ygIlk(d.neden))}</small></button>`;
  return `<div class="card">${kb('Uygulama nerede yanıldı?', { i: bi('ygTur', 'Hata türleri', T.map(([k]) => `<div class="yol-k"><b>${YG_TUR[k][0]}:</b> ${YG_TUR[k][1]}.</div>`).join('')) })}${ucSatir(`Şimdiye kadar ${YG.D.length} yanlış tespit bulundu ve düzeltildi. Sonuncusu ${kisaTarih(L[0][0].t)} ${L[0][0].t.slice(0, 4)}.`, T[1] && T[1][1] === T[0][1] ? `En sık iki neden ${YG_TUR[T[0][0]][0].toLocaleLowerCase('tr')} ve ${YG_TUR[T[1][0]][0].toLocaleLowerCase('tr')}: ikisi de ${T[0][1]} kez.` : `En sık neden ${YG_TUR[T[0][0]][0].toLocaleLowerCase('tr')} (${T[0][1]} kez): ${YG_TUR[T[0][0]][1]}.`, 'Eski rakama bakıp bir karar verdiysen o satırı yeniden oku. Al sat kuralı bunlarla değişmedi.')}
    <div class="rp-c yg-t">${T.map(([k, a]) => `<div><span>${YG_TUR[k][0]}</span><span class="rp-i"><i style="background:${YG_TUR[k][2]};left:0;width:${(a / mx * 100).toFixed(0)}%"></i></span><b>${a}</b></div>`).join('')}</div></div>
    <div class="card">${kb('Düzeltilen tespitler', { sag: 'yeniden eskiye' })}${L.slice(0, 9).map(satir).join('')}</div>${L.length > 9 ? grup(katla('ygeski', 'Daha eskiler', `${L.length - 9} düzeltme`, L.slice(9).map(satir).join(''))) : ''}
    <div class="note ky-alt-not">Bir güncellemede yanlış çıkan her rakam ve yorum, nedeniyle birlikte buraya eklenir.</div>`;
}

/* ---------- ekran ---------- */
SEK_YER.gecmis = { getiri: ['getiri'], karar: ['karar'], yanilgi: ['karar'], tahmin: ['tahmin'], duzeltme: ['duzeltme'] };
let YG_ONCE = store.get('ygGor', '9999'); // bu açılıştan önce en son bakılan gün; sonra yazılan düzeltmeler «yeni» görünür
const ygSonGun = () => (YG ? [YG.t, ...YG.D.map((d) => d.t)].sort().pop() : '');
function ekranGecmis() {
  if (!YG) ygYukle(); if (!GECMIS) gecmisYukle(); // ilk açılış çevrimdışıysa yeniden dener
  const geri = '<a class="iconbtn" href="#bugun" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>', s = ygSonGun(); if (s && store.get('ygGor', '') !== s) store.set('ygGor', s, true);
  return head('Sistem geçmişi', 'Ne kazandırdı, nerede yanıldı, neden?', geri) + sekmeli('gecmis', 'Sistem geçmişi bölümleri', [['getiri', 'Getiri', true, gecmisHtml], ['karar', 'Kararlar', true, ygKararlar], ['tahmin', 'Tahminler', true, ygTahminler], ['duzeltme', 'Düzeltmeler', true, ygDuzeltmeler]], 'getiri');
}
EKRAN.gecmis = ekranGecmis;

/* ---------- öbür ekranlar ---------- */
const ygGit = () => (YG ? `<a class="kr-git" href="#gecmis/karar"><span class="ct">Sistem nerede yanıldı?</span><small>kararların %${Math.round(YG.n[1] / YG.n[0] * 100)}’${sayiEk(String(Math.round(YG.n[1] / YG.n[0] * 100)), 'si')}</small></a>` : ''); // Portföy › Kazanç
function ygBugun() { // Bugün › Takip: yalnız yeni bir düzeltme ya da yenileme varsa; ekran açılınca kaybolur
  const s = ygSonGun(), g = store.get('ygGor', ''); if (!s || s === g) return ''; const y = g ? YG.D.filter((d) => d.t > g).length : 0;
  return `<a class="kr-git" href="#gecmis/${y || !g ? 'duzeltme' : 'karar'}"><span class="ct">Sistem geçmişi</span><small>${y ? `${y} yeni düzeltme` : g ? 'yenilendi' : 'yanılgılar ve nedenleri'}</small></a>`;
}
