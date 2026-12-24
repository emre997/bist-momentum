/* Kayıt koruması: işlem kaydındaki yanlışlar uyarılır, geri alınır ve düzeltilir; plan fiyatıyla yazılan işlem akşam gerçek kapanışla
   düzelir; kaçan karar, fiyatı gelmeyen hisse, bedelsiz ve eksiye düşen kasa Bugün'de sorulur. Alım satım kuralını değiştirmez. */
'use strict';

/* ---------- bedelsiz ve bedelli ---------- */
const bolOlay = (p) => { const y = p.splitsDone || []; return ((D.events && D.events.splits) || []).filter((e) => !y.includes(e.code + '|' + e.date)); };
function bolBekler(p, h) { // elindeki hissenin onaylanmamış bedelsizi
  if (h.eksik || !h.date) return null;
  return bolOlay(p).find((e) => e.code === h.code && e.ratio && e.tur !== 'bedelli' && h.date < e.date) || null;
}
const bolLot = (h, e) => Math.max(1, Math.floor(h.lot * e.ratio + 1e-6));
function bolIsle(p, code, tarih, satis = 0) { // bedelsizden sonra satış ya da alış yazılırsa lot önce yeni sayıya çevrilir
  const h = p.holdings.find((x) => x.code === code), e = h && bolBekler(p, h); if (!e || tarih < e.date) return;
  const n = bolLot(h, e); bolUygula(p, h, e.yak && satis && Math.abs(satis / n - 1) <= 0.12 ? satis : n, e); // oran yaklaşıksa satılan lot esas alınır
}
function bolUygula(p, h, lot, e) {
  h.cost = h.cost * h.lot / lot; if (h.sp && h.spt < e.date) h.sp = h.sp * h.lot / lot; h.lot = lot;
  p.splitsDone = [...(p.splitsDone || []), e.code + '|' + e.date];
}
function bolunmeKartlari(p) {
  return bolOlay(p).map((e) => {
    const h = p.holdings.find((x) => x.code === e.code && !x.eksik && x.date < e.date); if (!h) return '';
    const ek = `data-kod="${e.code}" data-tarih="${e.date}"`, tr = e.tur || 'bedelsiz', yeni = e.ratio ? bolLot(h, e) : h.lot;
    const bedelli = `<b>${e.code}</b> ${kisaTarih(e.date)} günü bedelli sermaye artırımı yaptı. Yeni pay alma hakkı ayrıldığı için fiyat düştü; hakkını kullanırsan ya da satarsan karşılığını alırsın.`;
    if (tr === 'bedelli') return `<div class="card isler">${kb('Bedelli sermaye artırımı')}<div class="small" style="margin:-2px 0 12px">${bedelli} Hakkını kullandıysan yeni lotunu ve ortalama maliyetini yaz; sattıysan geliri «Bakiyeyi düzelt» ile ekle.</div>
      <div class="grid2"><button class="btn sm" data-act="duzenle" data-kod="${e.code}">Lotu düzelt</button><button class="btn ghost sm" data-act="bolunmeYoksay" ${ek}>Tamam</button></div></div>`;
    return `<div class="card isler">${kb('Bedelsiz pay')}
      <div class="small" style="margin:-2px 0 12px"><b>${e.code}</b> ${kisaTarih(e.date)} günü bedelsiz verdi: 1 lot ${e.yak ? 'yaklaşık ' : ''}${virgul(e.ratio, 4)} lot oldu, fiyatı da o oranda düştü. ${num(h.lot)} lotun ${num(yeni)} lot olmalı; şimdiden böyle hesaplıyorum. ${e.yak ? 'Kesin oran genelde bir iki günde gelir ve lotu kendiliğinden düzeltir; aracı kurumundaki sayıyı görüyorsan yaz, görmüyorsan bekle.' : 'Aracı kurumundaki sayıyı onayla ya da düzelt.'}${tr === 'ikisi' ? ' Aynı gün bedelli de yaptı: hakkını kullanırsan lotun daha da artar.' : ''}</div>
      <div class="inrow"><input class="in" id="blm_${e.code}" inputmode="numeric" ${e.yak ? `placeholder="≈ ${num(yeni)}"` : `value="${yeni}"`} aria-label="${e.code} yeni lot sayısı"><button class="btn sm" data-act="bolunmeUygula" ${ek}>${e.yak ? 'Yaz' : 'Onayla'}</button></div>
      <button class="lnk" style="margin-top:6px" data-act="bolunmeYoksay" ${ek}>Lot sayım değişmedi</button></div>`;
  }).join('');
}

/* ---------- fiyatı gelmeyen hisse ---------- */
function veriYokKart(p, V) {
  const Y = V.hisseler.filter((h) => !h.s && !h.eksik); if (!Y.length) return '';
  const g = (h) => { const x = p.holdings.find((y) => y.code === h.code); return x && x.spt ? isGunuFarki(x.spt, D.dataDate) : null; }, uzun = Y.filter((h) => (g(h) || 0) > 5);
  return `<div class="banner warn">${ICON.warn}<span><b>${Y.map((h) => h.code).join(', ')}</b> için fiyat gelmedi. Son bilinen fiyatla gösteriliyor; verisi gelene kadar bu ${Y.length > 1 ? 'hisselerde' : 'hissede'} işlem yapma, karar bilinmiyor.${uzun.length ? ` ${uzun.map((h) => `${h.code} ${g(h)} iş günüdür yok`).join(', ')}: işleme kapanmış olabilir, aracı kurumundan bak.` : ''}</span></div>`;
}

/* ---------- kaçan karar günü ---------- */
const GEC_FAYDA = [[3, 1.5], [5, 1.4], [8, 1], [10, 0.9], [12, 0.7], [15, 0.4]]; // kaç iş günü geç alınırsa PPF'yi ay başına ortalama kaç puan geçti; zamanında 1,8 (2010-2026, EK 57)
function kacanKart(P, isVar) { // karar akşamından sonraki iki iş gününde uygulama hiç açılmadıysa
  const a = P.ap; if (!a || !a.gec || store.get('kacanGor', '') === a.date || (!isVar && !a.kacan)) return '';
  const sk = `${kisaTarih(D.nextMonthEnd)} kararına kadar ${altinSecimi() === 'ALTIN' ? 'altın fonunda' : 'PPF\'de'} bekler`, sat = P.satis.length || P.azalt.length;
  const al = { zayif: `Alımlar listede yok: borsa bu arada ortalamasının altına indi. Testte böyle geç alımlar iki dönemin birinde PPF'nin gerisinde kaldı. Para ${sk}.`,
    az: `Alımlar listede yok: sıradaki karara az kaldı. Testte son 5 iş gününe kalan alımlar PPF'yi geçemedi. Para ${sk}.`, yok: '' }[a.alimYok || 'var'];
  const [fg, fp] = GEC_FAYDA.find((x) => x[0] >= a.gec) || GEC_FAYDA[GEC_FAYDA.length - 1];
  return `<div class="card isler">${kb('Karar günü kaçmış', { sag: kisaTarih(a.date) })}<p class="og-p">${kisaTarih(a.date)} kararını ${a.gec} iş günü geç görüyorsun.${sat ? ' Satışları bekletme.' : ''}${al === undefined ? (P.alis.length ? ` ${sat ? 'Alımları da yap' : 'Alımları yine de yap'}: testte ${fg} iş günü geç alan, PPF'yi ay başına ortalama ${virgul(fp, 1)} puan geçti; zamanında alan 1,8.` : '') : al ? ' ' + al : ''}</p>
    <button class="btn ghost sm" style="margin-top:12px" data-act="kacanGor" data-t="${a.date}">Anladım</button></div>`;
}

/* ---------- işlem kaydederken bakılanlar ---------- */
function kytTarih() { // «Yaptım» için hazır gelen gün: borsa açılmadan ya da tatilde basıldıysa son iş günü
  const n = trSimdi(), b = bugunIso(); if (isGunu(parseIso(b)) && n.getHours() >= 10) return b;
  const d = parseIso(b); do { d.setDate(d.getDate() - 1); } while (!isGunu(d)); return iso(d);
}
function kytKontrol(p, x, veri) { // { dur } kaydettirmez, { sor } bir kez sorar
  if (x.tarih > bugunIso()) return { dur: 'Tarih bugünden ileri olamaz.' };
  if (!isGunu(parseIso(x.tarih))) return { sor: `${kisaTarih(x.tarih)} günü borsa kapalıydı.` };
  const h = p.holdings.find((y) => y.code === x.code), V = degerleme(p), hv = V.hisseler.find((y) => y.code === x.code);
  const st = D.stocks[x.code], ref = veri.fiyat0 || (st && st.p);
  if (x.tur === 'SAT' && hv && !h.eksik && x.lot > hv.lot && !(hv.bol && hv.bol.yak && x.lot <= hv.lot * 1.12)) {
    const o = x.lot / hv.lot; if (!(ref && x.tarih > D.dataDate && o >= 1.05 && Math.abs(x.fiyat * o / ref - 1) < 0.15)) return { dur: `Elinde ${num(hv.lot)} lot ${x.code} var.` };
    return { sor: `Kayıtta ${num(hv.lot)} lot var, ama fiyat da aynı oranda düşük: hisse bugün bedelsiz vermiş görünüyor. Öyleyse lotun ${num(x.lot)} yazılır.`, bol: x.lot };
  }
  const n = Math.max(1, Math.abs(isGunuFarki(x.tarih < D.dataDate ? x.tarih : D.dataDate, x.tarih < D.dataDate ? D.dataDate : x.tarih)));
  const bol = ((D.events && D.events.splits) || []).some((e) => e.code === x.code && e.date > x.tarih);
  if (ref && !bol && n <= 5) { const o = x.fiyat / ref, s = Math.pow(1.105, n); if (o > s || o < 1 / s) return { sor: `Fiyat son bilinenden (${num(ref, 2)} TL) çok uzak: ${pct((o - 1) * 100, 0)}. Hisse bir günde en çok %10 oynar.` }; }
  if (x.tur === 'AL') {
    const P = plan(p, V), bek = [...P.satis, ...P.azalt].reduce((a, y) => a + y.tutar, 0), t = x.lot * x.fiyat * (1 + ayar.kom()), eksik = t - V.bos - bek;
    if (eksik > Math.max(500, t * 0.01)) return { sor: `Bu alış ${tl(t)}, kasanda ${tl(Math.max(0, V.bos))} var. Dışarıdan para koyduysan önce «Para ekle»den yaz.` };
  }
  return null;
}

/* ---------- geri al ---------- */
let KYT_GERI = null;
function kytKaydet(p, once, mesaj) { pfYaz(p); KYT_GERI = once; toast(mesaj, true); }

/* ---------- kayıtlı işlemi düzeltmek ya da silmek ---------- */
function kasaEkle(p, ppf, altin) { // eksi tutar çıkarır; altın yetmezse PPF'den
  ppfSabitle(p); if (altin < 0) { const x = Math.min(-altin, altinDeger(p.cash.gold)); altinCikar(p, x); ppf += altin + x; } else if (altin > 0) altinEkle(p, altin);
  p.cash.ppf.tl += ppf;
}
const kasaNet = (t) => (t.side === 'AL' ? -(t.amount + t.fee) : t.amount - t.fee), kasaAltin = (t) => (t.kg !== undefined ? t.kg : altinPayi() === 100 ? kasaNet(t) : 0);
function islemGeri(p, t) { // bir kaydın hisseye ve kasaya etkisini geri alır; yapılamazsa false
  if (t.side === 'TRANSFER') {
    ppfSabitle(p);
    if (t.code === 'PPF → ALTIN') { altinCikar(p, Math.min(t.amount, altinDeger(p.cash.gold))); p.cash.ppf.tl += t.amount; } else { p.cash.ppf.tl -= t.amount; altinEkle(p, t.amount); }
    return true;
  }
  const h = p.holdings.find((x) => x.code === t.code);
  if (t.side === 'AL') {
    if (!h || h.lot < t.lot) return false;
    const top = h.lot * h.cost - t.amount - t.fee; h.lot -= t.lot; h.cost = h.lot > 0 ? top / h.lot : 0;
    kasaEkle(p, kasaAltin(t) - kasaNet(t), -kasaAltin(t)); return true;
  }
  const c = t.cost ?? (t.amount - t.fee + (t.tem || 0) - (t.pl || 0)) / t.lot;
  if (h) { h.cost = (h.lot * h.cost + t.lot * c) / (h.lot + t.lot); h.lot += t.lot; } else p.holdings.push({ code: t.code, lot: t.lot, cost: c, date: t.buyDate || t.date }); // t.tem satışta kalır
  kasaEkle(p, kasaAltin(t) - kasaNet(t), -kasaAltin(t)); return true;
}
function islemUygula(p, t, eski = t) { // kaydı güncel rakamlarıyla yeniden işler; eski: düzeltmeden önceki hali, para aynı yere girsin
  const h = p.holdings.find((x) => x.code === t.code);
  if (t.side === 'AL') {
    if (h) { h.cost = (h.lot * h.cost + t.amount + t.fee) / (h.lot + t.lot); h.lot += t.lot; } else p.holdings.push({ code: t.code, lot: t.lot, cost: (t.amount + t.fee) / t.lot, date: t.date });
    const g0 = altinDeger(p.cash.gold); bosParadanDus(p, t.amount + t.fee); if (t.kg !== undefined) t.kg = altinDeger(p.cash.gold) - g0; return true;
  }
  if (!h || h.lot < t.lot) return false;
  t.cost = h.cost; t.pl = t.amount - t.fee - t.lot * h.cost + (t.tem || 0); t.buyDate = h.date || t.buyDate; h.lot -= t.lot;
  const n = kasaNet(t), kg = kasaNet(eski) ? n * kasaAltin(eski) / kasaNet(eski) : 0; kasaEkle(p, n - kg, kg); if (t.kg !== undefined) t.kg = kg; return true;
}
function islemGun(p, code) { // eldeki hissenin ilk alış günü, kayıtlardan; lot kayıtlarla tutmuyorsa dokunulmaz
  const h = p.holdings.find((x) => x.code === code); if (!h) return; let n = 0, g = null;
  for (const t of p.trades.slice().reverse()) if (t.code === code) { if (t.side === 'AL') { if (n === 0) g = t.date; n += t.lot; } else if (t.side === 'SAT') n -= t.lot; }
  if (n === h.lot && g) h.date = g;
}
function islemDegistir(p0, i, yeni) { // yeni: { lot, fiyat, tarih } ya da silmek için null. Sonraki işlemler baştan hesaplanır. { p } ya da { hata }
  const p = JSON.parse(JSON.stringify(p0)), t = p.trades[i]; if (!t) return { hata: 'Kayıt bulunamadı.' };
  if (t.side !== 'TRANSFER' && (p.splitsDone || []).some((k) => { const [c, g] = k.split('|'); return c === t.code && g > t.date; })) return { hata: `${t.code} bu işlemden sonra bölündü; lot ve maliyeti Varlıklar'dan düzelt.` };
  const sonra = t.side === 'TRANSFER' ? [] : p.trades.slice(0, i).filter((x) => x.code === t.code), takildi = { hata: 'Bu kayıttan sonra hissenin lotu elle değişmiş. Lot ve maliyeti Varlıklar’dan düzelt.' };
  const h0 = p.holdings.find((x) => x.code === t.code); let tem = (h0 && h0.tem) || 0; if (h0) delete h0.tem; // eldekinin temettüsü ayrı durur, sonda geri konur
  for (const x of [...sonra, t]) if (!islemGeri(p, x)) return takildi;
  const eski = { ...t }, eskiGun = t.date, anahtar = t.side === 'AL' ? ['AL|' + t.code] : t.side === 'SAT' ? ['SAT|' + t.code, 'AZALT|' + t.code] : ['TR|100', 'TR|0'];
  if (yeni) {
    const e = t.side === 'SAT' ? (p.holdings.find((x) => x.code === t.code) || { lot: 0 }).lot : 0; if (e && yeni.lot > e) return { hata: `O gün elinde ${num(e)} lot vardı.` };
    if (e && yeni.lot !== t.lot) { const x = yeni.lot < t.lot ? -(t.tem || 0) * (1 - yeni.lot / t.lot) : e > t.lot ? tem * (yeni.lot - t.lot) / (e - t.lot) : 0; tem -= x; t.tem = (t.tem || 0) + x; } // temettü lotla birlikte yer değiştirir
    const o = t.amount ? t.fee / t.amount : ayar.kom();
    Object.assign(t, { lot: yeni.lot, price: yeni.fiyat, date: yeni.tarih, amount: yeni.lot * yeni.fiyat }); t.fee = t.amount * o; delete t.ref;
    if (!islemUygula(p, t, eski)) return takildi;
  } else { p.trades.splice(i, 1); tem += t.tem || 0; if (t.side === 'TRANSFER' && p.ayPlan) p.ayPlan.trDone = false; if (p.zararNotu && p.zararNotu.code === t.code) p.zararNotu = null; }
  for (const x of sonra.reverse()) if (!islemUygula(p, x)) return { hata: 'Sonraki satışlar bu lotla yapılamazdı. Lotu kontrol et.' };
  p.holdings = p.holdings.filter((x) => x.lot > 0 || x.eksik); if (t.side !== 'TRANSFER') islemGun(p, t.code);
  if (tem) { const h = p.holdings.find((x) => x.code === t.code), s = p.trades.find((x) => x.code === t.code && x.side === 'SAT'); if (h) h.tem = tem; else if (s) { s.tem = (s.tem || 0) + tem; s.pl += tem; } }
  for (const u of Object.values(p.uyum || {})) if (u.t === eskiGun && anahtar.includes(u.k)) { if (yeni) u.t = yeni.tarih; else { u.t = null; delete u.x; } }
  return { p };
}

/* ---------- plan fiyatıyla yazılan işlem: akşam verisi gelince o günün gerçek fiyatı ---------- */
let KYT_SF = null, KYT_YUKLE = false;
const kytBekleyen = (p) => p.trades.filter((t) => t.side !== 'TRANSFER' && t.date <= D.dataDate && (t.tah === 1 || (t.ref === undefined && t.ry === undefined && isGunuFarki(t.date, D.dataDate) < 9)));
async function kytYukle() {
  if (KYT_YUKLE) return; KYT_YUKLE = true;
  try { const r = await fetch('sonfiyat.json?ts=' + Date.now(), { cache: 'no-store' }); if (r.ok) KYT_SF = await r.json(); } catch (e) { /* çevrimdışı: sonraki açılışta */ }
  if (KYT_SF && KYT_SF.g[KYT_SF.g.length - 1] >= D.dataDate) ciz(); else KYT_SF = null;
}
function kytDuzelt(p0) { // değişen portföy ya da null. Alış o günün kapanışından; limitli satış limite değdiyse limitten, değmediyse kapanıştan
  if (!kytBekleyen(p0).length) return null;
  if (!KYT_SF) { kytYukle(); return null; }
  const S = KYT_SF, L = [], OL_ = (D.events && D.events.splits) || []; let p = p0;
  for (let i = p.trades.length - 1; i >= 0; i--) {
    const t = p.trades[i]; if (!kytBekleyen(p).includes(t)) continue;
    const j = S.g.indexOf(t.date), c = j >= 0 && S.c[t.code] ? S.c[t.code][j] : null, bol = OL_.some((e) => e.code === t.code && (e.date > t.date || (e.date === t.date && t.side === 'SAT'))), es = OL_.find((e) => e.code === t.code && e.date === t.date && e.ratio && e.tur !== 'bedelli');
    if (c === null || c === undefined || bol) { t.ry = 1; if (t.tah === 1) t.tah = 3; continue; } // o güne fiyat yok: plandaki kalır
    if (t.tah === 1) {
      const degdi = t.side === 'SAT' && t.how === 'limit' && ((S.l[t.code] || {})[j] !== undefined || c >= t.price - 0.005), f = degdi ? t.price : c, eski = t.price;
      if (Math.abs(f - eski) >= 0.005) {
        const r = islemDegistir(p, i, { lot: es ? Math.floor(t.lot * es.ratio + 1e-6) : t.lot, fiyat: f, tarih: t.date }); // alış günü bölündüyse aynı paraya yeni lot
        if (r.p) { p = r.p; const y = p.trades[i]; if (y.side === 'SAT') y.how = 'kapanis'; y.plan = eski; L.push([y.code, y.side, eski, f]); }
      }
      p.trades[i].tah = 2;
    }
    p.trades[i].ref = c;
  }
  if (L.length) p.duz = { t: D.dataDate, n: L.length, L: L.slice(0, 12) };
  return p;
}
function duzKart(p) {
  const d = p.duz; if (!d) return '';
  const yer = (x) => p.trades.findIndex((t) => t.code === x[0] && t.side === x[1] && Math.abs(t.price - x[3]) < 0.005);
  return `<div class="card">${kb('İşlem fiyatları düzeltildi', { sag: kisaTarih(d.t) })}<p class="og-p">Plan fiyatıyla yazılan ${d.n} işleme gerçek fiyat kondu: alışta o günün kapanışı, satışta limite değmediyse kapanış. Aracı kurumundaki rakam farklıysa satıra dokun, düzelt.</p>
    ${d.L.map((x) => { const i = yer(x), ic = `<span><b>${x[0]}</b> <span class="small sub">${x[1]}</span></span><span class="nw">${num(x[2], 2)} → <b>${num(x[3], 2)}</b></span>`; return i < 0 ? `<div class="row">${ic}</div>` : `<button class="row kyt-s" data-act="islemAc" data-i="${i}">${ic}</button>`; }).join('')}
    <button class="btn ghost sm" style="margin-top:12px" data-act="duzTamam">Tamam</button></div>`;
}

/* ---------- kasa eksiye düştüyse ---------- */
function kasaKart(p, V) {
  const x = -V.ppf; if (x <= Math.max(500, V.toplam * 0.003)) return '';
  const i = p.trades.findIndex((t) => t.side === 'AL'), t = i >= 0 ? p.trades[i] : null, az = t ? Math.ceil(x / (t.price * (1 + ayar.kom()))) : 0;
  return `<div class="card isler">${kb('Kasan eksi görünüyor', { sag: `−${tl(x)}` })}<p class="og-p">Yazdığın alışlar kayıtlı paranı ${tl(x)} aşıyor. Sebebi genelde ikisinden biri: son alışta daha az lot aldın ya da dışarıdan para koydun.</p>
    ${t && az < t.lot ? `<div class="small sub" style="margin-top:6px">${t.code} ${num(t.lot)} lot yazılı; ${num(t.lot - az)} lot olsaydı hesap tutardı.</div>` : ''}
    <div class="grid2" style="margin-top:12px">${t ? `<button class="btn sm" data-act="islemAc" data-i="${i}">Lotu düzelt</button>` : ''}<button class="btn ghost sm" data-act="akis" data-tutar="${Math.ceil(x)}">Para koydum</button></div></div>`;
}

/* ---------- pencereler: app.js pencereCiz ve pencereKaydet buradan devam eder ---------- */
const KYT_PENCERE = {
  islemDuz: {
    ciz: (v) => {
      const t = pfOku().trades[v.i]; if (!t) return ['<h3>Kayıt bulunamadı</h3>', true];
      const sil = `<button class="btn ghost sm" data-act="islemSil" data-i="${v.i}">Bu kaydı sil</button>`;
      if (t.side === 'TRANSFER') return [`<h3>${esc(t.code)}</h3><div class="small sub">${trTarih(t.date)}, ${tl(t.amount)}. Yapmadığın bir geçişse sil; para eski yerine döner.</div>${sil}`, true];
      return [`<h3>${t.code} ${t.side === 'AL' ? 'alışını' : 'satışını'} düzelt</h3>
        <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${t.lot}"></label><label class="f">Fiyat (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${virgul(t.price, 2)}"></label></div>
        <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${t.date}"></label>
        <div class="small sub">Kasa, maliyet ve sonraki satışların kârı yeni rakamla baştan hesaplanır.</div>${sil}`, false];
    },
    kaydet: (p, veri, v, hata) => {
      const t = p.trades[veri.i], lot = Math.round(sayiOku(v('shLot')) || 0), fiyat = sayiOku(v('shFiyat')), tarih = v('shTarih') || t.date;
      if (lot <= 0 || !fiyat || fiyat <= 0) return hata('Lot ve fiyatı yaz.');
      if (tarih > bugunIso()) return hata('Tarih bugünden ileri olamaz.');
      const r = islemDegistir(p, veri.i, { lot, fiyat, tarih }); if (r.hata) return hata(r.hata);
      delete r.p.trades[veri.i].tah; delete r.p.trades[veri.i].plan; return r.p;
    }
  }
};
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
  if (a === 'geriAl') { if (!KYT_GERI) return; store.set('pf', JSON.parse(KYT_GERI)); KYT_GERI = null; ciz(); return toast('Son kayıt geri alındı'); }
  if (a === 'islemAc') return pencereAc('islemDuz', { i: Number(b.dataset.i) });
  if (a === 'islemSil') { const p = pfOku(), once = JSON.stringify(p), r = islemDegistir(p, Number(b.dataset.i), null); if (r.hata) { document.getElementById('shMsg').textContent = r.hata; return; } pencereKapat(); kytKaydet(r.p, once, 'Kayıt silindi'); return ciz(); }
  if (a === 'duzTamam') { const p = pfOku(); delete p.duz; pfYaz(p); return ciz(); }
  if (a === 'kacanGor') { store.set('kacanGor', b.dataset.t, true); return ciz(); }
});
