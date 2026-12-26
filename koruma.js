/* Koruma: hatanın bedeli, temettü kaydı, «Sistem bozuldu mu?» kuralı, bekleme uyarısı ve yıllık bakım.
   Alım satım kuralını değiştirmez. Sayılar 2010–2026 testinden (gerçekçi emir, 22 karar günü): araştırma notları EK 23 ve EK 24. */
'use strict';

/* ---------- hatanın bedeli ---------- */
const KR_HATA = [ // hata, yıllık reel getiri farkı (puan), en derin düşüş (temel: %25,7 ve %34)
  ['Zarardaki hisseyi satmamak', -12.0, 47], ['Satışı 10 iş günü geciktirmek', -7.8, 39], ['Satışı 5 iş günü geciktirmek', -4.3, 34],
  ['«Çok çıktı» diye ilk 3 hisseyi almamak', -3.7, 21], ['Alımların beşte birini atlamak', -1.8, 31], ['Alıma 5 iş günü geç girmek', -1.1, 34]
];
const krHataIc = () => `<p>Testte sistemi kurala göre uygulayanla bu hatayı sürekli yapan arasındaki fark, yılda:</p>${KR_HATA.map(([ad, f, d]) => bks(ad, `${virgul(f, 1).replace('-', '−')} puan`, 'dn', `en derin düşüş %34 yerine %${d}`)).join('')}<p class="note">Kâr şartından önceki kuralla ölçüldü. Bir kerelik hatanın değil, alışkanlığın bedeli. En pahalısı satışta: kazanç birkaç büyük yükselişten gelir, küçük kalan zararlar bunu korur. Geçmiş sonuç gelecek için söz değildir.</p>`;
const krHataLink = () => `<button class="lnk" ${kt('hatabedel', 'Ertelesem ne olur?', krHataIc)}>Ertelesem ne olur?</button>`;
function krBekleyen(code, key, p) { // satış sinyali kaç iş günüdür bekliyor
  const st = D.stocks[code] || {}, h = p.holdings.find((x) => x.code === code), g = [st.x ? st.xs : null, p.seen[key]].filter(Boolean).sort()[0]; if (!g) return 0;
  const bas = h && h.date && h.date > g ? h.date : g; return bas < D.dataDate ? isGunuFarki(bas, D.dataDate) : 0;
}
function krSatisUyari(s, V, p) { // satış satırında görünen kısa not
  const h = V.hisseler.find((x) => x.code === s.code), n = krBekleyen(s.code, s.key, p), z = h && !h.eksik && h.kz < 0;
  if (n >= 1) return `<b>${n} iş günüdür bekliyor.</b> Testte 5 iş günü geciken satışlar yılda ${virgul(4.3, 1)} puan götürdü.${z ? ' Zararda olması satışı değiştirmez.' : ''}`;
  return z ? `Zararda olması satışı değiştirmez: testte zararı bekletmek yılda 12 puan götürdü.` : '';
}

/* ---------- karar bekliyor ---------- */
function krBekle() {
  const B = D.bekle; if (!B) return '';
  return `<div class="card isler">${kb('Bekle, karar verilmedi')}<p class="og-p">BIST100’ün ${kisaTarih(B.date)} kapanışı hiçbir kaynaktan alınamadı. Borsa ortalamasına yakın olduğu için sonuç değişebilir; bu yüzden ${B.aySonu ? 'ay sonu kararı' : 'alım kararı'} verilmedi.</p>
    <ul class="bk-l"><li>Yeni hisse alma. Aşağıda satış varsa onu yap: satış sinyalleri hisse fiyatlarından gelir, etkilenmez.</li><li>Motor bir sonraki çalışmada yeniden dener. Beklemek istemezsen GitHub’da <b>Actions</b>, <b>Motor</b>, <b>Run workflow</b>.</li></ul></div>`;
}

/* ---------- temettü ---------- */
const KR_TEM_STOPAJ = 0.15; // bireysel yatırımcı, 22 Aralık 2024'ten beri
function krTemettuler(p) { // elindeyken temettü veren ve henüz yazılmamış olanlar
  const yaz = new Set((p.temettu || []).map((x) => `${x.code}|${x.date}`));
  return ((D.events && D.events.dividends) || []).filter((e) => !yaz.has(`${e.code}|${e.date}`) && e.date <= D.dataDate).map((e) => {
    const h = p.holdings.find((x) => x.code === e.code && !x.eksik && x.date < e.date), sat = p.trades.filter((t) => t.side === 'SAT' && t.code === e.code && t.date >= e.date && t.buyDate && t.buyDate < e.date);
    const lot = (h ? h.lot : 0) + sat.reduce((a, t) => a + t.lot, 0); return lot > 0 ? { ...e, lot, net: lot * e.amount * (1 - KR_TEM_STOPAJ) } : null;
  }).filter((e) => e && e.net >= 1);
}
function krTemettuKart(p) {
  const e = krTemettuler(p)[0]; if (!e) return '';
  return `<div class="card isler">${kb('Temettü geldi mi?', { sag: e.code })}
    <div class="small" style="margin:-2px 0 12px"><b>${esc(e.code)}</b> ${kisaTarih(e.date)} günü hisse başına brüt ${num(e.amount, 2)} TL temettü verdi; fiyatı da o kadar düştü. Para birkaç gün içinde hesabına geçer. <b>Hesabına geçen net tutarı</b> yaz, zarar gibi görünmesin. Kutudaki tahmin %15 vergi düşülerek hesaplandı (${num(e.lot)} lot).</div>
    <div class="inrow"><input class="in" id="tmt_${esc(e.code)}" inputmode="decimal" value="${virgul(e.net, 2)}" aria-label="${esc(e.code)} net temettü (TL)"><button class="btn sm" data-act="krTemettu" data-kod="${esc(e.code)}" data-tarih="${e.date}">Kaydet</button></div>
    <span class="okmsg" id="tmtMsg"></span><button class="lnk" style="margin-top:6px" data-act="krTemettuYok" data-kod="${esc(e.code)}" data-tarih="${e.date}">Bana temettü gelmedi</button></div>`;
}
function krTemettuYaz(p, code, date, tutar) { // tutar 0: gelmedi, bir daha sorma. Para PPF'ye geçmiş sayılır; giriş değil kazançtır
  const e = krTemettuler(p).find((x) => x.code === code && x.date === date); if (!e) return false;
  p.temettu = [...(p.temettu || []), { code, date, lot: e.lot, amount: tutar, kayit: bugunIso() }]; if (!(tutar > 0)) return true;
  const h = p.holdings.find((x) => x.code === code && !x.eksik && x.date < date), sat = p.trades.filter((t) => t.side === 'SAT' && t.code === code && t.date >= date && t.buyDate && t.buyDate < date);
  if (h) h.tem = (h.tem || 0) + tutar * h.lot / e.lot;
  for (const t of sat) { const x = tutar * t.lot / e.lot; t.tem = (t.tem || 0) + x; t.pl = (t.pl || 0) + x; }
  bosParayaEkle(p, tutar, 0); return true;
}

/* ---------- Sistem bozuldu mu? ---------- */
const KR_SARI = 20, KR_KIRMIZI = 30; // sağlam sistemde 3 yılda görülme payı: %39 ve %4
const krRenk = (dd) => (dd <= -KR_KIRMIZI ? 'k' : dd <= -KR_SARI ? 's' : '');
function krDurmaIc(p, tarihHtml) {
  const d = dususDurumu(p), dd = d ? Math.min(0, d.dd) : null, r = dd === null ? '' : krRenk(dd), yer = dd === null ? 0 : Math.min(100, -dd / 40 * 100);
  const soz = dd === null ? 'Ölçüm için en az 5 günlük kayıt gerekiyor. Uygulamayı açtıkça dolacak.' : r === 'k' ? '<b>Kırmızı.</b> Yeni alımı durdur ve sistemi birlikte inceleyelim.' : r === 's' ? '<b>Sarı.</b> Sisteme yeni para ekleme, önce kurala uydun mu bak.' : '<b>Sorun yok.</b> Portföyün olağan aralıkta.';
  return `<div class="kr-dur"><div class="kr-ol" role="img" aria-label="Zirveden düşüş ${dd === null ? 'ölçülmedi' : yuzde1(dd)}; sarı sınır %20, kırmızı sınır %30"><i class="${r}" style="width:${yer.toFixed(1)}%"></i><u style="left:50%"></u><u style="left:75%"></u></div>
    <div class="kr-ol-y"><span>Zirve</span><span style="left:50%">−%20</span><span style="left:75%">−%30</span></div>
    <p class="og-p" style="margin-top:12px">${soz}${dd === null ? '' : ` Zirveden ${dd > -0.05 ? 'düşüş yok' : `${yuzde1(dd)} aşağıda`}.`}</p>
    <div class="tk-b">Sarı: %20 düşüş</div><div class="small sub">Yeni para ekleme. Geciken satış, atlanan alım var mı bak. Sağlam sistemde de sık olur: testten çıkan 3 yıllık yolların %39’u buraya indi.</div>
    <div class="tk-b">Kırmızı: %30 düşüş</div><div class="small sub">Yeni alımı durdur. Eldeki hisseler kendi satış sinyaliyle çıksın, para PPF’de beklesin. Sağlam sistemde nadirdir: yolların %4’ü.</div>
    <div class="tk-b">Takvim ölçüsü</div><div class="small sub">${tarihHtml}</div>
    ${nasil('durma', `Sınırlar, testteki getirilerden üretilen 20.000 rastgele 3 yıllık yoldan çıktı; temkin için yılda 4 puan düşüldü. Rakamlar kâr şartından önceki kuralın; yenisi testte daha az düştü ama sınırlar temkin için değişmedi. Kırmızı “kesin bozuldu” demek değildir, durup bakma eşiğidir.</p><p><b>Bilmen gereken:</b> Eski kural testte 2026’nın Ağustos–Ekim döneminde %33 düştü, yani kırmızıyı bir kez geçti. Sebebi tabanda kilitlenen üç hisseydi. Öncesinde, karar gününe göre, en çok %27 düşmüştü. Kırmızıdan sonra ne olduğunu henüz bilmiyoruz.</p><p>Uygulama senin yerine durmaz: emirleri göstermeye devam eder, karar senindir.`, 'Bu sınırlar nereden geldi?')}</div>`;
}
const krDurmaOzet = (p) => { const d = dususDurumu(p); if (!d) return 'henüz ölçülmedi'; const r = krRenk(d.dd); return r === 'k' ? '<span class="dn">kırmızı</span>' : r === 's' ? '<span class="am">sarı</span>' : 'sorun yok'; };
function krDusus(dd) { // düşüş kartının son cümlesi
  const r = krRenk(dd); if (!r) return '';
  return r === 'k' ? '<div class="ky-kutu" style="margin-top:12px"><b>Kırmızı sınır geçildi (%30).</b> Yeni alımı durdur; eldeki hisseler kendi satış sinyaliyle çıksın, para PPF’de beklesin. Sistemi birlikte incelemeden yeniden başlama.</div>'
    : '<div class="ky-kutu" style="margin-top:12px"><b>Sarı sınır geçildi (%20).</b> Sisteme yeni para ekleme. Geciken satış ya da atlanan alım var mı, Karnem’den bak. %30’da yeni alım durur.</div>';
}

/* ---------- yıllık bakım ---------- */
function krBakimlar() { // bu yıl ve gelecek yılın işleri, tarih sırasıyla
  const y = Number(bugunIso().slice(0, 4)), tY = Number([...TATILLER].sort().pop().slice(0, 4)), O = [];
  for (const v of [y, y + 1]) {
    O.push({ id: `vergi${v}`, t: `${v}-01-08`, ad: 'Vergi ve komisyon', ne: `PPF ve altın fonu vergisi uygulamada %${virgul(ayar.stopaj() * 100, 1)} ve %${virgul(ayar.altinStopaj(), 1)}, temettü vergisi %15. Yılbaşında değişmiş olabilir. Aracı kurumunun komisyonuna da bak; farklıysa Ayarlar’dan düzelt.` });
    if (v > tY) O.push({ id: `tatil${v}`, t: `${v - 1}-12-01`, ad: `${v} borsa tatilleri`, ne: `Uygulamanın tatil listesi ${tY} sonunda bitiyor. Eksik tatil karar gününü kaydırır. Borsa İstanbul tabloyu yayımlayınca Claude’a “${v} tatillerini ekle” yaz.` });
  }
  const uy = GECMIS && GECMIS.uretim; // 15 günde bir kendiliğinden yenilenir; 45 gündür yenilenmediyse kart çıkar
  if (uy) O.push({ id: `test${uy}`, t: iso(new Date(parseIso(uy).getTime() + 45 * 864e5)), oto: 1, ad: 'Geçmiş testini yenile', ne: `<a href="#gecmis/getiri">Sistem geçmişi</a> ayın 1’inde ve 16’sında yeni verilerle baştan hesaplanır. Son yenileme ${trTarih(uy)}. 45 günü geçerse görev aksamış demektir: Claude’a “geçmiş testini yenile” yaz.` });
  if (y <= 2027) O.push({ id: 'tablo2027', t: '2027-02-15', ad: '2027 tatil tablosu', ne: 'Borsa İstanbul 2027 tablosunu 22 Aralık 2026’da duyurdu. Uygulamadaki listeyle karşılaştırıldı, aynı çıktı: hafta içi 11 gün kapalı, 8 Mart ve 28 Ekim yarım gün. Yapman gereken bir şey yok.' });
  return O.filter((x) => x.t >= '2027-01-01').sort((a, b) => (a.t < b.t ? -1 : 1)); // liste Aralık 2026'da başladı
}
const KR_BITTI = { tablo2027: '2026-12-24' }; // Claude'un baktığı işler; telefonda ayrıca işaretlemek gerekmez
const krYapilan = () => Object.assign({}, KR_BITTI, store.get('bakim', {}));
const krBakimGelen = () => { const Y = krYapilan(), b = bugunIso(); return krBakimlar().filter((x) => !Y[x.id] && x.t <= b && Math.round((parseIso(b) - parseIso(x.t)) / 864e5) < 200); };
function krBakimKart() {
  const x = krBakimGelen()[0]; if (!x || store.get('bakimErtele', '') > bugunIso()) return '';
  return `<div class="card">${kb('Yıllık bakım', { sag: x.ad })}<p class="og-p">${x.ne}</p><div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="krBakim" data-id="${x.id}">Baktım</button><button class="btn ghost sm" data-act="krBakimErt">Bir hafta sonra</button></div></div>`;
}
function krBakimIc() {
  const Y = krYapilan(), b = bugunIso(), L = krBakimlar().filter((x) => !(Y[x.id] && x.t < b) && !(x.t < b && Math.round((parseIso(b) - parseIso(x.t)) / 864e5) >= 200)).slice(0, 5);
  return `<div class="kr-b"><h4>Yıllık bakım</h4><div class="card tight">${L.map((x) => `<div class="row"><button class="dok" ${kt('bkm_' + x.id, x.ad, `<p>${x.ne}</p>`)}>${x.ad}</button><b class="${Y[x.id] ? 'up' : x.t <= b ? 'dn' : ''}">${Y[x.id] ? '✓ bakıldı' : x.t <= b ? 'zamanı geldi' : x.oto ? 'kendiliğinden' : trTarih(x.t)}</b></div>`).join('')}</div></div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, ciz_ = () => { if (window.BM_CIZ) window.BM_CIZ(); };
  if (a === 'krTemettu' || a === 'krTemettuYok') {
    const p = pfOku(), kod = b.dataset.kod, x = a === 'krTemettu' ? sayiOku((document.getElementById('tmt_' + kod) || {}).value) : 0;
    if (a === 'krTemettu' && !(x > 0)) { mesaj('tmtMsg', 'Hesabına geçen tutarı yaz.', true); return; }
    if (krTemettuYaz(p, kod, b.dataset.tarih, x)) { pfYaz(p); if (x > 0) toast('Temettü kaydedildi'); ciz_(); } return;
  }
  if (a === 'krBakim') { store.set('bakim', Object.assign({}, krYapilan(), { [b.dataset.id]: bugunIso() }), true); toast('Kaydedildi'); return ciz_(); }
  if (a === 'krBakimErt') { store.set('bakimErtele', iso(new Date(parseIso(bugunIso()).getTime() + 7 * 864e5)), true); return ciz_(); }
});
