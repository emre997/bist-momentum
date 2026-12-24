/* Hane bütçem: her ay artan para nereye gitsin? Açık kurallarla sıralar: güvenlik parası → pahalı borç → sistem → birikim.
   Rakamlar yalnız bu cihazda durur (bm.hane); yedeğe, buluta ya da depoya girmez. nabiz.js'ten sonra yüklenir. */
'use strict';

const HN_DUSUS = 0.33;   // testte (gerçekçi emirlerle) en derin düşüş
const HN_PAY = 2;        // erken ödeme, PPF'yi en az bu kadar puan geçmeli (PPF'deki para elinin altında durur)
const HN_VERGI = 1.30;   // konut dışı tüketici kredisinde faizin üstüne binen vergi: KKDF %15 + BSMV %15. İş Bankası örneğiyle denendi: 400.000 TL, aylık %3,4, 24 ay → 27.375 TL taksit
/* BES devlet katkısı: oran 1 Ocak 2026'dan beri %20 (önce %30), üst sınır yıllık brüt asgari ücretin %20'si. Rakamlar 15 günlük görevde denetlenir. */
const HN_BES = { yil: 2027, oran: 20, ust: 103118, yatan: 515592, once: 79272 };
const hnFz = (H) => (H.konut || H.fz === null ? H.fz : H.fz * HN_VERGI); // taksiti belirleyen gerçek aylık faiz
const HN_SAYI = ['gelir', 'gider', 'taksit', 'nakit', 'borc', 'fz', 'n'];

function hnOku() {
  const o = store.get('hane', null), sy = (x) => (typeof x === 'number' && isFinite(x) && x >= 0) ? x : null, H = {};
  const v = o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  HN_SAYI.forEach((k) => { H[k] = sy(v[k]); });
  H.tek = v.tek === 1 ? 1 : 0; H.konut = v.konut === 0 ? 0 : 1; H.kayip = [3, 6, 12].includes(v.kayip) ? v.kayip : 3;
  const tr = (x) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) ? x : null;
  H.t = tr(v.t); H.kt = tr(v.kt); H.ertele = tr(v.ertele); H.yap = v.yap && typeof v.yap === 'object' && typeof v.yap.ay === 'string' ? v.yap : null;
  if (!o) { // ilk açılış: «Benim konutum»da kredi varsa oradan doldur
    const B = typeof kyBenAyar === 'function' ? kyBenAyar() : null;
    if (B && B.kr > 0 && B.fz !== null && B.vd >= 1 && /^\d{4}-\d{2}$/.test(B.ay)) {
      const K = kyKredi(B.kr, B.fz, Math.round(B.vd)), b = bugunIso(), m = Math.max(0, (Number(b.slice(0, 4)) - Number(B.ay.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(B.ay.slice(5, 7)));
      if (m < K.n) { H.taksit = Math.round(K.taksit); H.borc = Math.round(K.kalan(m)); H.fz = B.fz; H.n = K.n - m; H.kt = b; }
    }
  }
  return H;
}
const hnYaz = (H) => store.set('hane', H, true);
const hnTam = (H) => H.gelir > 0 && H.gider > 0 && H.nakit !== null;
function hnKredi(H) { // borç ve vade, girildiği günden bugüne kendiliğinden azalır
  if (!(H.taksit > 0) || !(H.borc > 0) || H.fz === null || !(H.n >= 1)) return null;
  const b = bugunIso(), t = H.kt || b, m = Math.max(0, (Number(b.slice(0, 4)) - Number(t.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(t.slice(5, 7)));
  const fz = hnFz(H), K = kyKredi(H.borc, fz, Math.round(H.n)); if (m >= K.n) return null;
  return { borc: K.kalan(m), n: K.n - m, fz, taksit: K.taksit };
}
function hnErken(fz, n, ceza) { // bugün 1 TL anapara kapatmanın yıllık getirisi (%): kapatılan taksitlerin iç verimi, ceza düşülmüş
  const i = fz / 100, q = i > 0 ? i / (1 - Math.pow(1 + i, -n)) : 1 / n, P = 1 + ceza / 100;
  const bd = (r) => Math.abs(r) < 1e-9 ? q * n : q * (1 - Math.pow(1 + r, -n)) / r;
  let lo = -0.05, hi = 0.3; for (let k = 0; k < 90; k++) { const r = (lo + hi) / 2; if (bd(r) > P) lo = r; else hi = r; }
  return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
}
const hnPpf = () => (Math.pow(1 + ppfGunlukNet(), 365) - 1) * 100;
function hnPlan(H, sistem) {
  const cik = H.gider + (H.taksit || 0), art = Math.round(H.gelir - cik), ayS = H.tek ? 6 : 3, hedef = ayS * cik, eks = Math.max(0, Math.round(hedef - H.nakit));
  const K = hnKredi(H); let kr = null;
  if (K) { const ceza = H.konut ? (K.n > 36 ? 2 : 1) : 0, g = hnErken(K.fz, K.n, ceza), p = hnPpf(); kr = { ...K, ceza, g, p, fark: g - p, pahali: g - p > HN_PAY }; }
  const sinir = H.kayip * cik / HN_DUSUS, bos = Math.max(0, Math.round(sinir - sistem)), o = { cik, art, ayS, hedef, eks, kr, sinir, bos, sistem, g: 0, b: 0, s: 0, f: 0 };
  let k = Math.max(0, art);
  o.g = Math.min(k, eks); k -= o.g;
  if (kr && kr.pahali) { o.b = Math.min(k, Math.round(kr.borc)); k -= o.b; }
  o.s = Math.min(k, bos); k -= o.s; o.f = k;
  return o;
}
const hnBuAy = () => bugunIso().slice(0, 7), hnAyAd = (a) => `${AYLAR[Number(a.slice(5)) - 1]} ${a.slice(0, 4)}`;
function hnAyEkle(a, n) { const x = Number(a.slice(0, 4)) * 12 + Number(a.slice(5)) - 1 + n; return `${Math.floor(x / 12)}-${String(x % 12 + 1).padStart(2, '0')}`; }
const HN_YER = [['g', 'PPF\'ye', 'güvenlik parası'], ['b', 'krediye', 'ara ödeme'], ['s', 'sisteme', 'portföyüne eklenir'], ['f', 'PPF\'ye', 'sistem dışında birikim']];

function hnSonuc(H, sistem) {
  if (!hnTam(H)) return '<div class="small sub">Gelirini, giderini ve kenardaki paranı gir; bu ay artan paranın nereye gideceğini söyleyeyim.</div><button class="btn sm" style="margin-top:12px" data-act="hnAc">Rakamlarımı gir</button>';
  const P = hnPlan(H, sistem), ay = hnBuAy(), yap = H.yap && H.yap.ay === ay ? H.yap : null;
  const adim = (no, ad, durum, met, ek) => `<div class="hn-a"><i class="${durum}">${durum === 'tm' ? '✓' : no}</i><div><b>${ad}</b><span>${met}</span>${ek || ''}</div></div>`;
  if (P.art <= 0 && !yap) {
    const ek = -P.art, dayan = ek > 0 ? H.nakit / ek : null;
    return `<div class="hn-u">Bu ay</div><div class="hn-h">Artan para yok</div>
      <div class="small sub" style="margin-top:8px">${ek ? `Gider ve taksit geliri <b>${tl(ek)}</b> aşıyor.${dayan > 0 ? ` Kenardaki paran bu hızla yaklaşık ${dayan < 1 ? '1 aydan az' : nf(0).format(Math.floor(dayan)) + ' ay'} yeter.` : ''}` : 'Gelirin giderle başa baş.'} Bu durumda sisteme para eklemek yerine önce açığı kapatmak gerekir.</div>`;
  }
  const kay = yap || P, dag = HN_YER.filter(([k]) => kay[k] >= 1);
  const bas = `<div class="hn-u">${yap ? `${AYLAR[Number(ay.slice(5)) - 1]} için ayrılan` : 'Bu ay artan para'}</div>${dag.map(([k, yer, ne]) => `<div class="hn-h"><b>${tl(kay[k])}</b> ${yer}<em>${ne}${yap && (k === 's' ? yap.sis : !yap.bekle) ? ' ✓' : ''}</em></div>`).join('')}`;
  const elle = (!yap || yap.bekle) && kay.g + kay.b + kay.f >= 1, sis = kay.s >= 1 && !(yap && yap.sis);
  const dug = `${elle || sis ? `<div class="${elle && sis ? 'grid2' : ''}" style="margin-top:12px">${elle ? '<button class="btn sm" data-act="hnKoydum">Ayırdım</button>' : ''}${sis ? `<button class="btn sm ${elle ? 'ghost' : ''}" data-act="hnSistem">Sisteme ekle</button>` : ''}</div>` : ''}${yap && yap.eski ? '<button class="lnk" data-act="hnGeri">Geri al</button>' : ''}`;
  // sıra: neden böyle
  const A = [], simdi = yap && !yap.bekle ? '' : P.g ? 'g' : P.b ? 'b' : P.s ? 's' : 'f';
  const n = P.art > 0 ? Math.ceil(P.eks / P.art) : null, bit = n ? hnAyEkle(ay, n - (yap && !yap.bekle ? 0 : 1)) : null;
  A.push(adim(A.length + 1, 'Güvenlik parası', P.eks ? (simdi === 'g' ? 'sm' : '') : 'tm', `${P.ayS} aylık gider${H.taksit > 0 ? ' ve taksit' : ''}: ${tl(P.hedef)}. Kenarda ${tl(H.nakit)} var${P.eks ? `, eksik ${tl(P.eks)}.${bit ? ` Bu hızla ${hnAyAd(bit)} tamam.` : ''}` : ', yeterli.'}`, `<div class="hn-c"><i style="width:${Math.min(100, P.hedef ? H.nakit / P.hedef * 100 : 100).toFixed(1)}%"></i></div>`));
  if (H.taksit > 0) {
    const K = P.kr, y = (x) => '%' + nf(1).format(x);
    A.push(adim(A.length + 1, 'Kredi', K ? (K.pahali ? (simdi === 'b' ? 'sm' : '') : 'tm') : '', !K ? 'Kalan borcu, aylık faizi ve vadeyi girersen erken ödeme kârlı mı söylerim.'
      : `Erken ödemek yılda ${y(K.g)} kazandırır, PPF ${y(K.p)}. ${K.pahali ? 'Erken ödeme daha kârlı.' : K.fark > -HN_PAY ? 'Neredeyse aynı; para elinin altında kalsın, erken ödeme gerekmez.' : 'Kredi daha ucuz; erken ödeme.'}`));
  }
  const kayTl = P.sistem * HN_DUSUS, zyf = !D.market.ok, yr = (typeof bostaDurum === 'function' ? bostaDurum(pfOku()).secim : null) === 'ALTIN' ? 'altın fonunda' : 'PPF\'de';
  A.push(adim(A.length + 1, 'Sistem', P.bos ? (simdi === 's' ? 'sm' : '') : 'tm', `${P.sistem >= 1 ? `İçinde ${tl(P.sistem)} var. Testteki gibi %${nf(0).format(HN_DUSUS * 100)} düşse kaybın ${tl(kayTl)}, yani ${nf(1).format(kayTl / P.cik)} aylık gider. ` : ''}Sınırın ${H.kayip} aylık gider: en çok ${tl(Math.round(P.sinir / 1000) * 1000)}.${P.bos ? (zyf ? ` Borsa zayıf olduğu için eklenen para şimdilik ${yr} bekler.` : '') : ' Sınıra ulaştın, fazlası dışarıda birikir.'}`));
  return `${bas}${dug}<div class="hn-s">Neden bu sıra?</div>${A.join('')}${hnBes(P)}`;
}
function hnBes(P) { // bilgi satırı: hesaba girmez, uzun vadeli birikim için seçenek
  const B = HN_BES, ay = 1000, kat = (y) => (Math.pow(1 + B.oran / 100, 1 / y) - 1) * 100;
  const ic = `<p>Kendi adına yatırdığın paraya devlet <b>%${B.oran}</b> ekler. ${ay.toLocaleString('tr-TR')} TL yatırana ${num(ay * B.oran / 100)} TL. Oran 1 Ocak 2026'da %30'dan %20'ye indi.</p>${bks('En çok devlet katkısı', tl(B.ust), '', `${B.yil} için; ${B.yil - 1} için ${tl(B.once)}`)}${bks('Buna ulaşmak için yatırman gereken', tl(B.yatan), '', `${B.yil} yılı toplamı`)}
    <h4>Katkının ne kadarı senin olur?</h4>${bks('3 yıldan önce ayrılırsan', 'hiçbiri')}${bks('3–6 yıl arası', '%15')}${bks('6–10 yıl arası', '%35')}${bks('10 yıldan sonra', '%60')}${bks('10 yıl ve 56 yaşla emeklilik', 'tamamı')}
    <div class="yol-k"><b>Yılda kaç puan eder?</b> Katkı bir kez eklenir. Paran 10 yıl durursa yılda yaklaşık ${virgul(kat(10), 1)}, 5 yıl durursa ${virgul(kat(5), 1)} puan ek getiri demektir. İçindeki fonu sen seçersin; asıl sonucu fonun getirisi belirler.</div>
    <div class="yol-k">Güvenlik paran ve pahalı borcun bitmeden, birkaç yıl içinde lazım olacak parayla girme.</div>`;
  return `<div class="hn-a hn-bes"><i>+</i><div><b>BES bir seçenek mi?</b><span>${P.eks ? 'Önce güvenlik parası. ' : ''}Uzun vadeli birikime devlet %${B.oran} ekliyor, ama tamamını almak için emekliliğe kadar kalmak gerekir. ${dok('hnBes', 'Şartları', 'BES devlet katkısı', ic)}</span></div></div>`;
}
function hnUyari(H) { // girilen borç, faiz ve vade taksitle uyuşuyor mu?
  const K = hnKredi({ ...H, kt: null }), vergi = !H.konut && H.fz > 0 ? `<div class="note" style="margin-top:6px">Konut dışı kredide faize vergi biner: girdiğin aylık %${virgul(H.fz, 2)}, KKDF ve BSMV ile <b>%${virgul(hnFz(H), 2)}</b> olur. Hesap bununla yapılır.</div>` : '';
  if (!K || Math.abs(K.taksit / H.taksit - 1) < 0.1) return vergi;
  return `${vergi}<div class="is-uy" style="margin-top:8px">Bu borç, faiz ve vadeye göre taksit yaklaşık ${tl(Math.round(K.taksit))} olmalı. ${H.konut ? 'Rakamları kontrol et.' : 'Bankanın yazdığı vergisiz faizi gir; vergiyi ben ekliyorum.'}</div>`;
}
function hnForm(H) {
  const gir = (k, et, mod = 'numeric', ph = '') => `<label class="f ky-f">${et}<input class="in" inputmode="${mod}" data-hn="${k}" value="${H[k] === null ? '' : mod === 'decimal' ? virgul(H[k], 3) : nf(0).format(H[k])}" placeholder="${ph}" aria-label="${et}"></label>`;
  const seg = (k, ad, L) => `<div class="small" style="margin-top:14px;font-weight:600">${ad}</div><div class="seg hn-seg" style="margin-top:6px;grid-template-columns:repeat(${L.length},minmax(0,1fr))" role="group" aria-label="${ad}">${L.map(([v, t]) => `<button class="${H[k] === v ? 'on' : ''}" aria-pressed="${H[k] === v}" data-act="hnSec" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
  return `<div class="ky-sengir">${gir('gelir', 'Aylık hane geliri (TL)')}${gir('gider', 'Aylık gider, taksit hariç (TL)')}${gir('taksit', 'Kredi taksitleri (TL)', 'numeric', 'yoksa boş')}${gir('nakit', 'Kenardaki para (TL)')}</div>
    <div class="note" style="margin-top:6px">Kenardaki para: vadeli, PPF ve nakit. Sistemdeki parayı yazma, onu ben ekliyorum.</div>
    ${seg('tek', 'Eve kaç maaş giriyor?', [[0, 'İki maaş'], [1, 'Tek maaş']])}
    ${seg('kayip', 'Sistemde en çok kaç aylık giderin kadar kaybı kaldırırsın?', [[3, '3 ay'], [6, '6 ay'], [12, '12 ay']])}
    ${H.taksit > 0 ? `<div class="ky-alt">Kredi bilgisi (isteğe bağlı)</div><div class="ky-kgir ky-krg" style="margin-top:8px">${gir('borc', 'Kalan borç (TL)')}${gir('fz', 'Aylık faiz %', 'decimal', '2,79')}${gir('n', 'Kalan ay')}</div>
    <div id="hnUyari">${hnUyari(H)}</div>${seg('konut', 'Kredi türü', [[1, 'Konut kredisi'], [0, 'Diğer']])}` : ''}
    <div style="margin-top:14px"><button class="btn sm" data-act="hnBitti">Tamam</button></div>${H.t ? '<button class="lnk" style="margin-top:6px" data-act="hnSil">Bilgileri sil</button>' : ''}`;
}
function haneKarti(V) {
  const H = hnOku(), acik = !!KY.ac.hane;
  const nas = `Artan para = gelir − gider − taksit. Sırayla üç yere bakılır.</p><p><b>1) Güvenlik parası:</b> iki maaşta 3, tek maaşta 6 aylık gider. PPF'de durabilir ama sisteme eklenmez. Hepsini tek fonda tutma: bir kısmı başka bir kurumun PPF'sinde ya da vadesiz/kısa vadeli mevduatta dursun. Eylül 2026'da 7 portföy şirketinin 131 fonu işleme kapatıldı ve parası olanlar bir süre çekemedi. Mevduatta ise kişi ve banka başına 1 milyon 600 bin TL'ye kadar devlet güvencesi var (1 Ocak 2027'ye kadar 1 milyon 200 bin).</p><p><b>2) Kredi:</b> erken ödemenin getirisi PPF'nin bugünkü net getirisini en az ${HN_PAY} puan geçerse önce borç azaltılır. Konut kredisinde erken ödeme cezasının yasal üst sınırı (kalan vade 36 aya kadarsa %1, uzunsa %2) düşülür, diğer kredilerde ceza yoktur. Konut dışındaki kredilerde (ihtiyaç, taşıt, kart) faizin üstüne %30 vergi biner: %15 KKDF ve %15 BSMV. Bankanın söylediği oran vergisizdir, hesap vergili oranla yapılır. PPF faizi değişir, kredi faizin sabit kalır; faizler düşerse cevap değişebilir.</p><p><b>3) Sistem:</b> testteki en derin düşüşte (%${nf(0).format(HN_DUSUS * 100)}) kaybın seçtiğin sınırı geçmeyecek kadar.</p><p>Bunlar sabit kuralların hesabıdır, kişiye özel yatırım danışmanlığı değildir. Rakamlar yalnız bu telefonda durur, yedek dosyasına girmez.`;
  return `<div class="card" id="hane">${kb('Hane bütçem', { i: bi('n_hane', 'Nasıl hesaplandı?', `<p>${nas}</p>`) })}<div id="hnSonuc">${hnSonuc(H, V.toplam)}</div>
    <details class="ky-det" style="margin-top:14px${!acik && !hnTam(H) ? ';display:none' : ''}" data-kyd="hane" ${acik ? 'open' : ''}><summary><span class="ky-sum-t">Rakamlarımı gir ya da değiştir</span><i class="ky-chev"></i></summary><div class="ky-det-b">${hnForm(H)}</div></details></div>`;
}
function hnHatirlat() { // Bugün ekranı: 3 ayda bir
  const H = hnOku(); if (!H.t || !hnTam(H)) return '';
  const b = bugunIso(); if (b < kyAyEkle(H.t, 3) || (H.ertele && H.ertele > b)) return '';
  return `<div class="card" id="haneSor">${kb('Gelir gider hâlâ aynı mı?')}<div class="small">Son girişin ${kyTarih(H.t)}: gelir <b>${tl(H.gelir)}</b>, gider <b>${tl(H.gider)}</b>, kenardaki para <b>${tl(H.nakit)}</b>.</div>
    <div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="hnAyni">Evet, aynı</button><button class="btn ghost sm" data-act="hnDegis">Değişti</button></div><button class="lnk" style="margin-top:4px" data-act="hnSonra">Bir hafta sonra sor</button></div>`;
}
function hnEklendi(tutar) { // «Para ekle» penceresi bu karttan açılıp kaydedildi
  const H = hnOku(), ay = hnBuAy();
  if (!(H.yap && H.yap.ay === ay)) { const P = hnPlan(H, degerleme(pfOku()).toplam); H.yap = { ay, g: P.g, b: P.b, f: P.f }; if (P.g + P.b + P.f >= 1) H.yap.bekle = 1; }
  H.yap.s = tutar; H.yap.sis = 1; hnYaz(H);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act^="hn"]'); if (!b) return;
  const act = b.dataset.act, H = hnOku(), gun = bugunIso(), sis = () => degerleme(pfOku()).toplam;
  if (act === 'hnAc') { KY.ac.hane = true; store.set('kyAc', KY.ac, true); ciz(); const y = document.querySelector('[data-hn="gelir"]'); if (y) y.focus(); return; }
  if (act === 'hnSec') { H[b.dataset.k] = Number(b.dataset.v); H.t = gun; }
  else if (act === 'hnBitti') { if (!hnTam(H)) { toast('Gelir, gider ve kenardaki parayı gir'); return; } KY.ac.hane = false; store.set('kyAc', KY.ac, true); H.t = gun; }
  else if (act === 'hnSil') { store.set('hane', null, true); KY.ac.hane = false; ciz(); return; }
  else if (act === 'hnKoydum') {
    const y = H.yap && H.yap.ay === hnBuAy() ? H.yap : null, P = y || hnPlan(H, sis()), K = hnKredi(H); if ((y && !y.bekle) || !(P.g + P.b + P.f >= 1)) return;
    H.yap = { ay: hnBuAy(), g: P.g, b: P.b, s: P.s, f: P.f, ...(y && y.sis ? { sis: 1 } : {}), eski: { nakit: H.nakit, borc: H.borc, n: H.n, kt: H.kt } };
    H.nakit += P.g + P.f; if (P.b && K) { H.borc = Math.max(0, Math.round(K.borc - P.b)); H.n = K.n; H.kt = gun; }
    toast('Ayrıldı');
  }
  else if (act === 'hnGeri') { if (H.yap && H.yap.eski) { const y = H.yap; Object.assign(H, y.eski); H.yap = y.sis ? { ay: y.ay, g: y.g, b: y.b, s: y.s, f: y.f, sis: 1, bekle: 1 } : null; } }
  else if (act === 'hnSistem') { const y = H.yap && H.yap.ay === hnBuAy() ? H.yap : hnPlan(H, sis()); pencereAc('akis', { yon: 'ekle', tutar: Math.round(y.s), hane: 1 }); return; }
  else if (act === 'hnAyni') { H.t = gun; H.ertele = null; toast('Güncel'); }
  else if (act === 'hnSonra') { const x = parseIso(gun); x.setDate(x.getDate() + 7); H.ertele = iso(x); }
  else if (act === 'hnDegis') { KY.ac.hane = true; store.set('kyAc', KY.ac, true); location.hash = '#portfoy/hane'; return; }
  hnYaz(H); ciz();
});
document.addEventListener('input', (e) => {
  const el = e.target; if (!el || !el.matches || !el.matches('[data-hn]')) return;
  const k = el.dataset.hn, bos = el.value.trim() === '', n = bos ? null : k === 'fz' ? kySayi(el.value) : kyTLOku(el.value), ust = k === 'fz' ? 15 : k === 'n' ? 360 : 1e11;
  if (!bos && (!isFinite(n) || n < 0 || n > ust)) { el.setAttribute('aria-invalid', 'true'); return; }
  el.removeAttribute('aria-invalid');
  const H = hnOku(), once = H.taksit > 0; H[k] = n; H.t = bugunIso(); if (k === 'borc' || k === 'n' || k === 'fz') H.kt = bugunIso(); if (['gelir', 'gider', 'taksit', 'nakit'].includes(k) && H.yap && H.yap.ay === hnBuAy()) delete H.yap.eski;
  hnYaz(H);
  const s = document.getElementById('hnSonuc'); if (s) s.innerHTML = hnSonuc(H, degerleme(pfOku()).toplam);
  const u = document.getElementById('hnUyari'); if (u) u.innerHTML = hnUyari(H);
  if (once !== H.taksit > 0) { const p = el.selectionStart; ciz(); const y = document.querySelector('[data-hn="taksit"]'); if (y) { y.focus(); try { y.setSelectionRange(y.value.length, y.value.length); } catch (er) { /* yok say */ } } }
});
