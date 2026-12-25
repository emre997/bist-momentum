/* Hisse kimliği (#arastir/THYAO/kimlik): yıllar içinde pek değişmeyen huyları, payına göre geçmişi, kötü haftalarında yanındakiler, neyle oynadığı ve en sert
   günlerinin nedeni. Karne'deki büyük arama sonuçları da burada. Tanımlar EK 67, 68 ve 69.
   Sayılar arastir.json'dan (motor: kimlik.py), elle araştırılan bölüm kimlik.json'dan gelir; ayın 1'inde ve 16'sında beş hisse eklenir.
   Yalnız bilgidir: listeyi, kararı ve emirleri değiştirmez. arastir.js'ten sonra yüklenir. */
'use strict';

/* ---------- veri ---------- */
let KIM = null, KIM_SAAT = 0, KIM_BEK = null, KIM_HATA = false, KIM_DN = 1; // kimlik.json, son deneme saati, süren indirme, inemedi mi, pay tablosunda açık dönem
function kimYukle() {
  if (KIM_BEK) return KIM_BEK; KIM_SAAT = Date.now();
  return KIM_BEK = arsJson('kimlik.json').then((x) => { if (!x || !x.v || !Array.isArray(x.sira) || !Array.isArray(x.borsa)) throw new Error('kimlik.json eksik'); if (KIM && JSON.stringify(KIM) === JSON.stringify(x)) return; KIM = x; arsCiz(); }).catch((e) => { console.warn('kimlik', e); if (!KIM && !KIM_HATA) { KIM_HATA = true; arsCiz(); } }).finally(() => { KIM_BEK = null; });
}
setTimeout(kimYukle, 2100);
const kimIste = () => { if (Date.now() - KIM_SAAT > (KIM ? 216e5 : 2e4)) kimYukle(); }; // inemediyse 20 saniye, indiyse 6 saat sonra ekran açılınca yeniden istenir: yeni kimlikler uygulama kapatılmadan gelir
const kimVar = (k) => !!(KIM && KIM.v[k] && ARS && ARS.v[k] && ARS.v[k].k && ARS.v[k].k.p); // kimliği hazır mı
const kimHazir = () => arsHisseler().filter(kimVar).sort((a, b) => a.localeCompare(b)), kimSirada = () => (KIM ? KIM.sira.filter((k) => ARS.v[k] && ARS.v[k].b === 30 && !KIM.v[k]) : []);
const kimDonem = (q) => { const s = ARS.t.slice(2, 4); return q.y.length === 2 ? [`${q.y[0]}–17`, `${q.y[1]}–${s}`] : [`${q.y[0]}–${s}`]; };
const kimAy = (t) => `${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`, kimSure = (a, b) => { const n = Math.round((grGun(b) - grGun(a)) / 30.44), y = Math.floor(n / 12), m = n % 12; return n < 12 ? `${n} ay` : `${y} yıl${m ? ` ${m} ay` : ''}`; };
const kimVe = (L) => L.join(', ').replace(/, (?=[^,]*$)/, ' ve '), kimBag = (k) => (ARS.v[k] ? `<a href="#arastir/${k}">${k}</a>` : k);
const kimPc = (v) => (Math.abs(v) < 0.05 ? '%0,0' : pct(v)); // kıpırdamayan güne işaret konmaz
const kimTl = (x) => `${num(Math.round(x / 500) * 500)} TL`;

function kimSatir(k) { // Varlıklar › Kimlikler listesi: oynaklığı ve borsa payı
  const v = ARS.v[k], V = Object.keys(ARS.v).filter((a) => ARS.v[a].b === 30 && ARS.v[a].k).map((a) => ARS.v[a].k.o[0]), a = Math.min(...V), b = Math.max(...V), o = v.k.o[0];
  return `<a class="ars-r" href="#arastir/${k}/kimlik"><span><span class="ars-a"><b class="code">${k}</b><small>${esc(v.ad)}</small></span><span class="mbar"><i style="width:${Math.min(100, Math.max(2, (o - a) / (b - a || 1) * 100)).toFixed(0)}%;background:var(--mut)"></i></span></span><span class="l-d"><b>${arsY(o, 0)}</b><small>oynaklık</small></span></a>`;
}

/* ---------- 1) nasıl bir hisse? ---------- */
function kimSerit(ad, deger, k, D, sol, sag) { // BIST 30 içindeki yeri: her nokta bir hisse
  const V = D.map((x) => x[1]), a = Math.min(...V), b = Math.max(...V), yer = (v) => ((v - a) / (b - a || 1) * 100).toFixed(1), ben = D.find((x) => x[0] === k);
  return `<div class="kim-s"><div><b>${ad}</b><span>${deger}</span></div><div class="kim-st" aria-hidden="true">${D.filter((x) => x[0] !== k).map((x) => `<i style="left:${yer(x[1])}%"></i>`).join('')}${ben ? `<i class="bu" style="left:${yer(ben[1])}%"></i>` : ''}</div><div class="kim-sa"><span>${sol}</span><span>${sag}</span></div></div>`;
}
function kimHuyKart(k) {
  const v = ARS.v[k], q = v.k, B = Object.keys(ARS.v).filter((a) => ARS.v[a].b === 30 && ARS.v[a].k && ARS.v[a].x), n = B.length, s = q.sr, [dd, tepe, dip, geri] = q.dd, E = kimDonem(q);
  const yer = v.b !== 30 ? '' : s === 1 ? "BIST 30'un en sakin hissesi. " : s === n ? "BIST 30'un en oynak hissesi. " : s <= n / 3 ? "BIST 30'un sakin hisselerinden. " : s <= n * 2 / 3 ? "Oynaklığı BIST 30'un ortalarında. " : "BIST 30'un oynak hisselerinden. ";
  const ne = `${yer}Sıradan bir gün ${arsY(q.g[0])}, ayda bir gün ${arsY(q.g[1])} ya da daha fazla oynuyor.`, bas = Math.max(2010, q.y[0]);
  const ben = `${s <= n / 3 ? 'Günlük oynaması az diye güvende sanma. ' : ''}${bas}'${sayiEk(bas, 'den')} beri bir kez tepesinden ${arsY(-dd, 0)} düştü${geri ? ` ve tepesini ${kimSure(tepe, geri)} sonra yeniden gördü` : ', tepesini hâlâ görmedi'}. Ne kadar koyduğun, hangi gün aldığından daha önemli.`;
  const not = `<p>Kimlikte yalnız yıllar içinde pek değişmeyen huylar var. 71 hissede 2010–17 ile 2018–26’yı karşılaştırdık: oynaklık ve borsaya bağlılık kalıcı çıktı; hangi göstergenin işe yaradığı ya da hissenin borsayı geçip geçmediği kalıcı çıkmadı.</p><p>Her ölçü, sonraki yılları en iyi anlatan süreyle hesaplanır: günlük oynama son 2 yıldan, borsaya bağlılık son 5 yılın haftalarından. Şeritteki her nokta bir BIST 30 hissesi, büyük olan bu hisse.</p><p>Sayılar her akşam yenilenir. Temettü dahil.</p>`;
  return `<div class="card" id="kimHuy">${kb('Nasıl bir hisse?', { i: bi('kim_huy', 'Kimlik nasıl çıkarıldı?', not) })}${ucSatir(ne, KIM.v[k].kim, ben)}
    ${kimSerit('Oynaklık', `yılda ${arsY(q.o[0], 0)}`, k, B.map((a) => [a, ARS.v[a].k.o[0]]), 'sakin', 'oynak')}${kimSerit('Borsaya bağlılık', `hareketinin ${arsY(v.x.r2, 0)}'${sayiEk(v.x.r2, 'si')} borsadan`, k, B.map((a) => [a, ARS.v[a].x.r2]), 'kendi havasında', 'borsayla birlikte')}
    ${bks('BIST100 %10 düşerse', pct(-10 * v.x.b), v.x.b > 0 ? 'dn' : 'up', `ortalama; son 5 yıl${q.e ? `. ${E[0]}: ${pct(-10 * q.e[1])}` : ''}`)}${q.o.length === 3 ? bks('Oynaklık eskiden', `${arsY(q.o[1], 0)} ve ${arsY(q.o[2], 0)}`, '', E.join(' ve ')) : ''}${bks('En derin düşüş', pct(dd, 0), 'dn', `${kimAy(tepe)} – ${kimAy(dip)}`)}</div>`;
}

/* ---------- 2) payına göre ne olurdu? ---------- */
const KIM_PAY = [100, 50, 25, 10, 0];
function kimPayKart(k) {
  const q = ARS.v[k].k, E = kimDonem(q), d = Math.min(KIM_DN, E.length - 1), P = q.p.map((x) => x[d]), mx = Math.max(1, ...P.map((x) => -x[1])), [t, y, , on, h] = P;
  const satir = (x, i) => `<div class="kim-p${KIM_PAY[i] === 10 ? ' on' : ''}"><span>${KIM_PAY[i] ? `<b>%${KIM_PAY[i]}</b> hisse` : '<b>Hiç</b>, hep PPF'}</span><span class="rp-i"><i style="left:0;width:${Math.max(0.8, -x[1] / mx * 100).toFixed(1)}%;background:${x[1] ? 'var(--dn)' : 'var(--surf3)'}"></i></span><b class="${x[1] ? 'dn' : ''}">${x[1] ? pct(x[1], 0) : 'yok'}</b><b>${arsY(x[0], 0)}</b></div>`;
  const not = `<p>Paranın bir bölümü ${k}, kalanı PPF. Ayın ilk işlem gününde paylar yeniden eşitlenir, her alış ve satışta %0,2 masraf sayılır. Temettü dahil, vergi yok.</p><p>«En derin düşüş», paranın o dönemde gördüğü en yüksek yerden en aşağı indiği yer. TL olarak; enflasyon düşülmedi. Her dönem baştan başlar, iki döneme yayılan bir düşüş burada daha küçük görünebilir.</p><p><b>Neden bu tablo?</b> 71 hissede sınadık: düşüşü en çok azaltan şey hangi göstergeyi kullandığın değil, ne kadar koyduğun çıktı. 26 göstergenin hiçbiri, parayı baştan bölüp payını hiç değiştirmemekten daha az düşmedi.</p>`;
  return `<div class="card" id="kimPay">${kb('Ne kadar koysan ne olurdu?', { i: bi('kim_pay', 'Nasıl hesaplandı?', not) })}${ucSatir(`${arsBuyuk(arsDe(E[d]))} yarısını koyan yılda ${arsY(y[0], 0)} kazandı, en çok ${arsY(-y[1], 0)} düştü. Hepsini koyan ${arsY(t[0], 0)} kazandı, ${arsY(-t[1], 0)} düştü.`, `Kalan para PPF'de yılda ${arsY(h[0], 0)} kazandı. Ayda bir eşitleyince yükselişten sonra biraz satmış, düşüşten sonra biraz almış oluyorsun.`, `100.000 TL'nin %10'u ${k} olsaydı en kötü dönemde toplam paran yaklaşık ${kimTl(-on[1] * 1000)} gerilerdi.`)}
    ${E.length > 1 ? arsSeg('kimDn', E.map((x, i) => [i, x]), d, 'Dönem', 'ars-s') : ''}<div class="kim-p h"><span>payın</span><span>en derin düşüş</span><span></span><span>yılda</span></div>${P.map(satir).join('')}</div>`;
}

/* ---------- 3) kötü haftalarında yanındakiler ---------- */
function kimYanKart(k) {
  const w = ARS.v[k].k.w; if (!w) return ''; const A = w.a.map((x) => x[0]), U = w.u.map((x) => x[0]), hep = [w.h, w.x, w.g, ...w.a.map((x) => x[1]), ...w.u.map((x) => x[1])].map((v) => ['', v]), g = Math.round(w.g * 10) / 10;
  const c = (L) => mrCb(L.map(([ad, v, r]) => [ad, v, r || (v < 0 ? 'var(--dn)' : 'var(--up)')]), (v) => pct(v), true, hep);
  const not = `<p>2018'den beri ${k} için en kötü %10'luk haftalar alındı (${w.n} hafta) ve aynı haftalarda öbür BIST 30 hisselerinin ortalama değişimine bakıldı. O haftaların onda birinden çoğunda fiyatı olmayan yeni hisseler sayılmaz.</p><p>Bu listeler kısmen kalıcı: 71 hissede 2010–17'nin en çok birlikte düşen üçünden %46'sı 2018–26'da da ilk 10'daydı, en az düşenlerin %38'i son 10'daydı. Şansla %14 olurdu.</p>`;
  return `<div class="card" id="kimYan">${kb('Düşerken yanında kim var?', { i: bi('kim_yan', 'Nasıl bakıldı?', not) })}${ucSatir(`2018'den beri en kötü ${w.n} haftasında ortalama ${arsY(-w.h)} düştü. Yanında en çok ${kimVe(A)} düştü.`, '', `${w.a[0][1] <= 0.75 * w.h ? `${A[0]} elindeyse ${k} riski pek dağıtmaz` : `${A[0]} ile ${k} birbirini dengelemiyor, çoğu kez birlikte düşüyor`}. Aynı haftalarda ${U[0]} ve ${U[1]} daha az düştü; gram altın ${g > 0 ? `ortalama ${arsY(g)} arttı` : g < 0 ? `ortalama ${arsY(-g)} geriledi` : 'yerinde saydı'}.`)}
    ${c([[k, w.h, 'var(--txt)'], ['BIST100', w.x, 'var(--yan)']])}<h3 class="kim-a">En çok düşenler</h3>${c(w.a.map(([a, v]) => [kimBag(a), v]))}<h3 class="kim-a">En az düşenler</h3>${c([...w.u.map(([a, v]) => [kimBag(a), v]), ['Gram altın', w.g, 'var(--gold)']])}</div>`;
}

/* ---------- 4) neyle oynuyor? ---------- */
const KIM_HAL = { var: ['iki dönemde de', 'v'], degisken: ['dönemden döneme', 'd'], yok: ['bağ yok', 'y'], haber: ['haberle', 'h'] };
function kimNeKart(k) {
  const m = KIM.v[k], S = m.ne.filter((x) => x.s && x.s[0] !== null && x.s[0] !== undefined), r2 = (x) => (x === null || x === undefined ? 'ölçülemedi' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${nf(2).format(Math.abs(x))}`);
  const not = `<p>${k} ile başka bir fiyatın haftalık değişimleri yan yana kondu, BIST100'ün etkisi ikisinden de çıkarıldı. +1 hep aynı yönde, −1 hep ters yönde, 0 bağ yok demek. 0,15'in altı bağ sayılmaz.</p>${S.map((x) => bks(esc(x.a), `${r2(x.s[0])} ve ${r2(x.s[1])}`)).join('')}<p>İlk sayı 2018–21, ikincisi 2022 sonrası. Bakılacak fiyatlar sonuç görülmeden seçildi. «Haberle» diyenler bu hesaptan değil, en sert günlerin nedeninden.</p>`;
  return `<div class="card" id="kimNe">${kb('Neyle oynuyor, neyle oynamıyor?', { i: bi('kim_ne', 'Bu bağlar nasıl ölçüldü?', not) })}<div class="kim-nl">${m.ne.map((x) => `<div class="kim-n"><div><b>${esc(x.a)}</b><em class="${KIM_HAL[x.h][1]}">${KIM_HAL[x.h][0]}</em></div><p>${esc(x.m)}</p></div>`).join('')}</div><h3 class="kim-a">Neye bakmalı?</h3><ul class="kim-l">${m.bak.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
}

/* ---------- 5) en sert günleri ---------- */
const kimKay = (L) => (L && L.length ? `<span class="kim-k">${L.map(([ad, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(ad)}</a>`).join('')}</span>` : '');
const kimGun = (d, g, ic, alt, kay) => `<div class="kim-g"><div><b class="${kzSinif(d)}">${pct(d)}</b><time datetime="${g}">${kisaTarih(g)}<br>${g.slice(0, 4)}</time></div><div><p>${ic}</p><small>${alt}</small>${kay}</div></div>`;
function kimGunKart(k) {
  const m = KIM.v[k], q = ARS.v[k].k, G = m.gun.slice().sort((a, b) => (a.g < b.g ? 1 : -1)), h = G.filter((x) => x.h).length, n = G.length, yan = (x) => [['BIST100', x.x], ...(x.b || [])].map(([a, v], i, L) => `<span class="nw">${a} ${kimPc(v)}${i < L.length - 1 ? ',' : ''}</span>`).join(' ');
  const not = `<p>${kimAy(m.t)}'${sayiEk(m.t.slice(0, 4), 'e')} kadarki 5 yılda hissenin borsadan en çok ayrıldığı günler: üç yükseliş, üç düşüş, aralarında en az 10 iş günü. Önce hissenin borsaya bağlı payı çıkarıldı; o yüzden BIST100'ün de sert oynadığı günler burada az.</p><p>Nedenler haberlerden elle araştırıldı, kaynağı yanında. Güvenilir bir neden bulunmayan güne «nedeni bulunamadı» yazıldı, tahmin yazılmadı.</p><p><b>Toparlar mı?</b> 71 hissenin böyle sert düşüşlerinden sonraki 3 ayda BIST100'e göre ortalama fark 2010–17'de 0, 2018–26'da −1,9 puan oldu; sıradan günlerden sonra ikisinde de +1,3 puandı.</p>`;
  const B = KIM.borsa, bx = q.bx && q.bx.length === B.length ? B.map((x, i) => [x, q.bx[i]]).filter((x) => x[1] !== null).sort((a, b) => (a[0].g < b[0].g ? 1 : -1)) : [];
  return `<div class="card" id="kimGun">${kb('En sert günleri', { i: bi('kim_gun', 'Bu günler nasıl seçildi?', not), sag: 'son 5 yıl' })}${ucSatir(h === n ? `Borsadan en çok ayrıldığı ${n} günün hepsinin nedeni haberlerde bulundu.` : `Borsadan en çok ayrıldığı ${n} günün ${h ? `${arsInde(h)} neden bulundu` : 'hiçbirinde neden bulunamadı'}${h ? `, ${arsInde(n - h)} bulunamadı` : ''}.`, '', 'Sert düşüş toparlanma işareti değil: 71 hissede böyle günlerden sonraki 3 ay, her zamankinden 1 ile 3 puan daha kötü geçti.')}${G.map((x) => kimGun(x.d, x.g, esc(x.n), yan(x), kimKay(x.k))).join('')}
    ${bx.length ? `<details class="nb-dn" data-kat="kimbx"${ACIK.kimbx ? ' open' : ''}><summary>Borsanın en sert ${bx.length} gününde ne yaptı?</summary><div>${bx.map(([x, d]) => kimGun(d, x.g, esc(x.n), `BIST100 ${pct(x.x)}`, kimKay(x.k))).join('')}<div class="note" style="margin-top:8px">Son 5 yıl. 5 Ocak 2023'te de BIST100 %7,4 düştü; o günün hisse kapanışları elimizde eksik olduğu için listede yok.</div></div></details>` : ''}</div>`;
}
const kimSekme = (k) => `${kimHuyKart(k)}${kimPayKart(k)}${kimYanKart(k)}${kimNeKart(k)}${kimGunKart(k)}<div class="note ky-alt-not">Haberler ve bağlar ${trTarih(KIM.v[k].t)} tarihinde araştırıldı; öbür sayılar her akşam yenilenir.</div>`;
const kimSiraNot = (k) => { const L = kimSirada(), i = L.indexOf(k); return i < 0 ? '' : `<div class="note ky-alt-not">${k} için kimlik kartı ${i ? `sırada: önünde ${i} hisse var` : 'sıradaki ilk kart'}. Ayın 1'inde ve 16'sında beş hisse ekleniyor.</div>`; };

/* ---------- Karne: büyük aramanın sonuçları ---------- */
/* EK 67 (25 Aralık 2026): [kural sayısı, dönemler, ilk dönemin en iyi 20'si [kendi döneminde, öbüründe], son dönemin en iyi 20'si, bütün kuralların ortalaması [ilk, son], iki dönemde birden yarım puan geçen %]; tutmaya göre yılda puan */
const KIM_ARA = { H: [421200, ['2010–17', '2018–26'], [0.1, 0.3], [9.0, -5.8], [-6.8, -1.2], 0], XU: [304704, ['2010–17', '2018–26'], [6.2, -6.2], [15.7, -3.1], [-3.6, -1.3], 1.4], ONS: [304704, ['1972–99', '2000–26'], [10.9, -6.8], [1.1, 4.7], [5.3, -4.0], 0.3], GRAM: [304704, ['2005–15', '2016–26'], [4.1, -16.5], [5.7, -3.3], [-4.2, -7.6], 0] };
function kimArama(v) {
  const [n, et, a, b, o] = KIM_ARA[v], ad = v === 'H' ? 'hisseler' : arsAra(v), sy = num(n), f = (x) => virgul(Math.abs(x), 1);
  const M = { H: [`Hisseler için ${sy} al sat kuralını tek tek denedik. Hiçbiri iki dönemde birden hep tutmayı geçemedi.`, `Çok kural denenince en iyisi, o dönemin şansına en çok uyan oluyor. ${et[1]}'nın en iyi 20 kuralı ${et[0]}'de yılda ${f(b[1])} puan geride kalmıştı.`, 'Daha çok kural denemek daha iyi kural bulmak demek değil. Kural dene bölümünü aklındaki bir fikri sınamak için kullan.'],
    XU: [`BIST100 için ${sy} al sat kuralını tek tek denedik. ${et[0]}'nin en iyi 20'si sonraki dönemde tutmanın ${f(a[1])} puan gerisinde kaldı.`, 'Çok kural denenince en iyisi, o dönemin şansına en çok uyan oluyor. İki dönemde birden geçen kural sayısı da şansın vereceği kadardı.', 'Borsanın geçmişine bakıp «en iyi kuralı» seçmek kazandırmadı. Bir kuralda en iyi dönemine değil, iki dönemde de ayakta kalıp kalmadığına bak.'],
    ONS: [`Ons için ${sy} al sat kuralını tek tek denedik. ${et[0]}'un en iyi 20'si sonraki dönemde tutmanın ${f(a[1])} puan gerisinde kaldı.`, `Çok kural denenince en iyisi, o dönemin şansına en çok uyan oluyor. ${et[0]}'da ons yıllarca düştüğü için kuralların %94'ü tutmayı geçti; o dönemin +${f(b[1])} puanı bu yüzden üstünlük sayılmaz.`, '75 ve 250 günlük ikilisi iki dönemde de geride kalmadı, ama kanıt değil: iki dönemde birden geçen kural sayısı şansın vereceği kadardı.'],
    GRAM: [`Gram altın için ${sy} al sat kuralını tek tek denedik. ${et[0]}'in en iyi 20'si sonraki dönemde tutmanın ${f(a[1])} puan gerisinde kaldı.`, 'Çok kural denenince en iyisi, o dönemin şansına en çok uyan oluyor. Gram uzun süre yükseldiği için dışarıda geçen zaman kazançtan götürdü.', 'Gramda girip çıkmak yerine ne kadar koyacağını belirleyip tutmak daha iyi sonuç vermiş.'] }[v];
  const sr = (e, x, og) => `<div class="ars-i"><span><b>${e} için en iyi 20</b><small>öbür dönemde bütün kuralların ortalaması ${arsFk(og)}</small></span>${x.map(arsIsaretli).join('')}</div>`;
  const not = `<p>Al şartında ${v === 'H' ? '63' : '57'} ayar tek tek ve ikişer ikişer, sat şartında ters işaretler, zirveden düşüş ve gün sayısı denendi. İşaret kapanışta oluşur, işlem ertesi kapanışta yapılır; masraf düşülür.</p><p>Bir dönemde en iyi çıkan 20 kuralı alıp öbür dönemde ne yaptıklarına baktık. Gerçekten iyi olsalardı orada da önde olurlardı. Yarım puanın altı fark sayılmaz.</p><p>Bir de fiyatla işaretlerin gününü birbirinden kaydırıp aynı aramayı yüzlerce kez yaptık. ${{ H: '100 denemenin 15’inde', XU: '100 denemenin 80’inde', ONS: '100 denemenin 28’inde', GRAM: '100 denemenin 67’sinde' }[v]} en az gerçeği kadar iyi bir «en iyi» çıktı: bulunanlar şansla da açıklanıyor.</p><p>Ölçüm 25 Aralık 2026.</p>`;
  return `<div class="card" id="kimArama">${kb(`${v === 'H' ? '421' : '305'} bin kuralı denedik`, { i: bi('kim_ara', 'Büyük arama nasıl yapıldı?', not) })}${ucSatir(...M)}<div class="ars-i h"><span>tutmaya göre, yılda puan</span><span>kendi dönemi</span><span>öbür dönem</span></div>${sr(et[0], a, o[1])}${sr(et[1], b, o[0])}</div>`;
}
/* EK 68: 71 hisse, 2015–2026; her yıl sonu yalnız o güne kadarki bilgiyle seçilip ertesi yıl uygulandı. [yol, yılda %, ortalama en derin düşüş %] */
const KIM_YOL = [['Hep tutmak', 30.5, -61], ['Her hisseye kendi en iyi yolu', 27.2, -50], ['Borsa 200 günlüğün üstündeyken tutmak', 27.0, -54], ['26 göstergenin karması', 30.0, -31], ['Yarısı hisse, yarısı PPF', 28.2, -30], ['Hiç almayıp PPF', 20.1, 0]];
function kimYol() {
  const not = `<p>Karne'deki 71 hisse. 2014'ten 2025'e her yıl sonunda, yalnız o güne kadarki veriyle her hisse için 26 gösterge ve hep tutmak arasından en iyisi seçildi, ertesi yıl uygulandı. Boştaki para PPF'de, her alış satışta %0,2 masraf.</p><p>Sekiz seçme yöntemi denendi: hissenin kendi en iyisi, herkese ortak en iyi, huyuna göre gruplar, ilk beşin karması… Hep tutmayı güvenilir biçimde geçen çıkmadı.</p><p>«26 göstergenin karması», göstergelerin kaçta kaçı yukarı diyorsa paranın o kadarını hissede tutar; ortalama %54. Aynı %54'ü sabit tutmak da yılda %29,0 kazandırıp %32 düştü: fark göstergeden değil, daha az hisse tutmaktan.</p><p>Bugünkü listeye girenler geçmişte iyi giden şirketler; gerçek sonuç daha zayıftır. Ölçüm 25 Aralık 2026.</p>`;
  return `<div class="card" id="kimYol">${kb('Her hisseye kendi yolunu seçseydik?', { i: bi('kim_yol', 'Nasıl canlandırıldı?', not) })}${ucSatir("Her hisse için o güne kadarki en iyi göstergeyi seçip ertesi yıl uygulamak, hep tutmanın yılda 3,3 puan gerisinde kaldı.", "Hissenin «en iyi yolu» sürekli değişiyor: aynı hisse 12 yılda ortalama 3 ile 4 ayrı yol seçti. Güçlü kanıt aradığımızda 852 kararın 848'inde yanıt «hep tut» oldu.", "Hisseye özel al sat zamanı aramak yerine ne kadar koyacağına karar ver: yarısını PPF'de tutmak düşüşü yarıya indirdi, yılda 2,3 puana mal oldu.")}
    <div class="ars-i h"><span>71 hisse, 2015–2026</span><span>yılda</span><span>düşüş</span></div>${KIM_YOL.map(([ad, g, d]) => `<div class="ars-i kim-y"><span><b>${ad}</b></span><span>${arsY(g)}</span><span class="${d ? 'dn' : ''}">${d ? pct(d, 0) : 'yok'}</span></div>`).join('')}</div>`;
}
/* EK 68-B: 71 hissede 2010–17 ile 2018–26 arasındaki sıra ilişkisi */
const KIM_KAL = [['Ne kadar oynak olduğu', 0.62], ['Borsaya ne kadar bağlı olduğu', 0.61], ['En derin düşüşü', 0.27], ['Dolarla bağı', 0.25], ["BIST100'ü geçmesi", 0.13], ["PPF'yi geçmesi", 0.12], ['Göstergelerin işe yaraması', -0.05]];
function kimKalici() {
  const not = `<p>Her özellik için 71 hisse 2010–17'de ve 2018–26'da ayrı ayrı sıraya dizildi, iki sıra karşılaştırıldı. 100: sıralama hiç değişmedi. 0: ilk dönem, ikinciyi hiç anlatmadı.</p><p>Birbirine benzeyen hisseler de kısmen kalıcı: bir hisseye en çok benzeyen üç hissenin %45'i sonraki dönemde de ilk 10'daydı, şansla %14 olurdu.</p><p>Ölçüm 25 Aralık 2026.</p>`;
  return `<div class="card" id="kimKalici">${kb('Hissenin nesi kalıcı?', { i: bi('kim_kal', 'Kalıcılık nasıl ölçüldü?', not) })}${ucSatir('Oynaklığı ve borsaya bağlılığı yıllarca benzer kalıyor. Hangi göstergenin işe yaradığı ve borsayı geçip geçmediği kalmıyor.', '', 'Geçen dönem borsayı geçti diye alınan hissenin yine geçeceğini bu veri söylemiyor. Kimlik kartlarında bu yüzden kalıcı huylar var.')}
    <div class="kim-kb">${KIM_KAL.map(([ad, v]) => `<div><span>${ad}</span><span class="rp-i"><i style="left:0;width:${Math.max(0.8, v * 100).toFixed(0)}%;background:${v >= 0.5 ? 'var(--up)' : 'var(--mut)'}"></i></span><b>${Math.max(0, Math.round(v * 100))}</b></div>`).join('')}</div><div class="note" style="margin-top:10px">100: sıralama hiç değişmedi. 0: ilk dönem ikinciyi hiç anlatmadı.</div></div>`;
}
const kimKarne = (v) => kimArama(v) + (v === 'H' ? kimYol() + kimKalici() : '');

document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act="kimDn"]'); if (!b) return; KIM_DN = Number(b.dataset.v); arsCiz(); });
