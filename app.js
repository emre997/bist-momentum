/* BIST Momentum – uygulama v2
   data.json'u okur, kuralları portföyüne göre TL ve yüzdeyle uygular.
   Portföy sadece bu telefonda saklanır; Portföy sekmesinden yedek alabilirsin. */
'use strict';

const TATILLER = new Set([
  '2026-01-01','2026-03-20','2026-04-23','2026-05-01','2026-05-19','2026-05-27','2026-05-28','2026-05-29',
  '2026-07-15','2026-10-29','2027-01-01','2027-03-09','2027-03-10','2027-03-11','2027-04-23','2027-05-17',
  '2027-05-18','2027-05-19','2027-07-15','2027-08-30','2027-10-29'
]);
const AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const AY3 = ['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];
const GUNLER = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const HISSE_SAYISI = 10;

/* ---------- yardımcılar ---------- */
const $app = document.getElementById('app');
const nf = (d) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (x, d = 0) => (x === null || x === undefined || isNaN(x)) ? '–' : nf(d).format(x);
const tl = (x) => num(x) + ' TL';
const pct = (x, d = 1) => (x === null || x === undefined || isNaN(x)) ? '–' : (x >= 0 ? '+%' : '−%') + nf(d).format(Math.abs(x));
const yuzde = (x) => '%' + nf(0).format(x);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const trTarih = (s, gun = false) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}` + (gun ? ` · ${GUNLER[d.getDay()]}` : ''); };
const kisaTarih = (s) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]}`; };
const isGunu = (d) => d.getDay() > 0 && d.getDay() < 6 && !TATILLER.has(iso(d));
const sayiOku = (s) => { // Türkçe yazımı da anlar: 568.037 → 568037 · 46,9 → 46.9 · 15.75 → 15.75
  s = String(s || '').trim().replace(/\s|TL|%/gi, ''); if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = Number(s); return isNaN(v) ? null : v;
};
function trSimdi() { const n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 180) * 60000); }
const bugunIso = () => iso(trSimdi());
function beklenenVeriTarihi() {
  const n = trSimdi(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (!(isGunu(d) && n.getHours() * 60 + n.getMinutes() >= 19 * 60 + 15)) { do { d.setDate(d.getDate() - 1); } while (!isGunu(d)); }
  return iso(d);
}
const store = {
  get(k, def) { try { const v = localStorage.getItem('bm.' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('bm.' + k, JSON.stringify(v)); } catch (e) { /* depolama yoksa yok say */ } },
  del(k) { try { localStorage.removeItem('bm.' + k); } catch (e) { /* yok say */ } }
};
const ICON = {
  cal: '<svg viewBox="0 0 24 24" stroke="#FF4A3D"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" stroke="#F5B84A"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  gold: '<svg viewBox="0 0 24 24" stroke="#D8B35A" style="width:26px;height:26px"><path d="M4 18h16l-3-8H7z"/><path d="M9 10l1.5-4h3L15 10"/></svg>',
  ok: '<svg viewBox="0 0 24 24" stroke="#22D07A" style="width:22px;height:22px"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>'
};
const brand = '<div class="brand"><span class="badge"><span>BM</span></span>BIST MOMENTUM</div>';
const head = (b, a, sag = '') => `<div class="head"><div>${brand}<h1>${b}</h1><div class="subt">${a}</div></div>${sag}</div>`;
const kaydetSatiri = (id, deger, ph, etiket, mod = 'decimal') => `<label class="f">${etiket}<div class="inrow"><input class="in" id="${id}" inputmode="${mod}" placeholder="${ph}" value="${deger}"><button class="btn sm" data-act="kaydet" data-id="${id}">KAYDET</button></div><span class="okmsg" id="${id}Msg"></span></label>`;

/* ---------- veri ---------- */
let D = null;
async function veriYukle() {
  try {
    const r = await fetch('data.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    D = await r.json(); store.set('lastData', D);
  } catch (e) { D = store.get('lastData', null); }
}

/* ---------- ayarlar ---------- */
const ayar = {
  kural: () => store.get('goldRule', 'SMA200'),
  ppf12: () => store.get('ppf12', null),
  kom: () => store.get('kom', 0.2) / 100
};

/* ---------- portföy (telefonda) ---------- */
function bosPf() { return { v: 2, holdings: [], cash: { ppf: { tl: 0, date: null }, gold: { tl: 0, gram: null } }, trades: [], flows: [], snaps: {}, plans: {}, ayPlan: null }; }
function pfOku() {
  let p = store.get('pf', null);
  if (!p) { // v1'den taşı
    p = bosPf();
    const sermaye = store.get('capital', null), kodlar = store.get('holdings', []);
    if (sermaye) { p.cash.ppf = { tl: sermaye, date: bugunIso() }; p.flows.push({ date: bugunIso(), amount: sermaye }); }
    for (const k of kodlar) p.holdings.push({ code: k, lot: 0, cost: 0, date: bugunIso(), eksik: true });
    store.set('pf', p);
  }
  return Object.assign(bosPf(), p);
}
const pfYaz = (p) => store.set('pf', p);

function ppfDeger(c) { // PPF bakiyesini yıllık getiri tahminiyle bugüne taşır
  if (!c.tl) return 0;
  const oran = (ayar.ppf12() ?? 40) / 100;
  const gun = c.date ? Math.max(0, (parseIso(D.dataDate) - parseIso(c.date)) / 86400000) : 0;
  return c.tl * Math.pow(1 + oran, gun / 365);
}
const altinDeger = (c) => (!c.tl ? 0 : c.gram ? c.tl * D.gold.today.gram / c.gram : c.tl);
function degerleme(p) {
  const hisseler = p.holdings.map((h) => {
    const s = D.stocks[h.code] || null;
    const fiyat = s ? s.p : h.cost;
    const deger = h.lot * fiyat, maliyet = h.lot * h.cost;
    return { ...h, s, fiyat, deger, kz: deger - maliyet, kzPct: maliyet ? (deger / maliyet - 1) * 100 : null };
  });
  const hisse = hisseler.reduce((a, x) => a + x.deger, 0);
  const ppf = ppfDeger(p.cash.ppf), altin = altinDeger(p.cash.gold);
  return { hisseler, hisse, ppf, altin, bos: ppf + altin, toplam: hisse + ppf + altin };
}
function bosParaTazele(p) { // bakiyeleri bugünkü değere sabitle
  p.cash.ppf = { tl: ppfDeger(p.cash.ppf), date: D.dataDate };
  p.cash.gold = { tl: altinDeger(p.cash.gold), gram: D.gold.today.gram };
}
function bosParayaEkle(p, tutar, altinPayi) {
  bosParaTazele(p);
  const a = tutar * (altinPayi ?? 0) / 100;
  p.cash.gold.tl += a; p.cash.ppf.tl += tutar - a;
}
function bosParadanDus(p, tutar) { // önce PPF'den, yetmezse altından
  bosParaTazele(p);
  const x = Math.min(tutar, p.cash.ppf.tl); p.cash.ppf.tl -= x; tutar -= x;
  p.cash.gold.tl = Math.max(0, p.cash.gold.tl - tutar);
}

/* ---------- kurallar ---------- */
function altinPayi(snap) {
  const kural = ayar.kural();
  if (kural === 'SMA200') return snap.up ? 100 : 0;
  const ppf = ayar.ppf12();
  if (ppf === null) return null;
  return (snap.up ? 50 : 0) + (snap.ret12m > ppf ? 50 : 0);
}
const gecerliAltinPayi = () => altinPayi(D.isMonthEnd ? D.gold.today : D.gold.lastMonthEnd);
const payYazi = (p) => p === null ? 'PPF getirisini gir' : p === 100 ? 'Altın BYF' : p === 50 ? '%50 altın + %50 PPF' : 'PPF';

function isGunuFarki(a, b) { // a'dan b'ye kaç iş günü
  let n = 0; const d = parseIso(a), son = parseIso(b);
  while (d < son) { d.setDate(d.getDate() + 1); if (isGunu(d)) n++; }
  return n;
}
function sonrakiIsGunu(s) { const d = parseIso(s); do { d.setDate(d.getDate() + 1); } while (!isGunu(d)); return iso(d); }
function neZaman() { // işlemler hangi gün yapılacak
  const x = sonrakiIsGunu(D.dataDate), b = bugunIso();
  if (b >= x) return 'BUGÜN';
  const yarin = new Date(parseIso(b)); yarin.setDate(yarin.getDate() + 1);
  return iso(yarin) === x ? 'YARIN' : GUNLER[parseIso(x).getDay()].toLocaleUpperCase('tr-TR');
}

/* Ay sonu planı: ay sonu günü canlı hesaplanır, sonraki günlerde dondurulmuş haliyle
   yapılana ya da atlanana kadar ana sayfada kalır. */
function ayPlani(p, V) {
  const K = D.isMonthEnd ? D.dataDate : D.lastMonthEndList.date;
  const L = D.isMonthEnd ? D.list : D.lastMonthEndList;
  const ok = D.isMonthEnd ? D.market.ok : L.marketOk;
  let ap = p.ayPlan && p.ayPlan.date === K ? p.ayPlan : null;
  const canli = D.isMonthEnd || (!ap && isGunuFarki(K, D.dataDate) <= 2);
  if (!canli || V.toplam <= 0) return ap;
  const listeKod = ok ? L.top.map((x) => x.code) : [];
  const elde = V.hisseler.map((h) => h.code);
  const kalan = elde.filter((c) => listeKod.includes(c));
  const kom = ayar.kom();
  const skips = ap ? ap.skips : [], trDone = ap ? ap.trDone : false;
  const haric = [...new Set([...(ap ? ap.haric : []), ...elde])];
  const cands = ok ? L.top.concat(L.reserve).map((x) => ({ code: x.code, rank: x.rank, price: x.price })) : [];
  const slot = ok ? HISSE_SAYISI - kalan.length : 0;
  // her alım toplamın %10'u; boştaki para (satışlar dahil) yetmezse eşit bölünür, eldekiler satılıp dengelenmez
  const nb = Math.min(slot, cands.filter((c) => !haric.includes(c.code) && !skips.includes(c.code)).length);
  const satilacak = V.hisseler.filter((h) => !listeKod.includes(h.code) || (h.s && h.s.x));
  const bos = V.bos + satilacak.reduce((t, h) => t + h.deger * (1 - kom), 0);
  const hedef = V.toplam * 0.10;
  const tutar = nb > 0 ? Math.min(hedef, bos / (nb * (1 + kom))) : hedef;
  ap = { date: K, ok, tutar, hedefTutar: hedef, slot, haric, cands, sat: elde.filter((c) => !listeKod.includes(c)), skips, trDone };
  p.ayPlan = ap; pfYaz(p);
  return ap;
}

function plan(p, V) {
  const kom = ayar.kom();
  const pay = gecerliAltinPayi() ?? 0;
  const hedef = pay === 100 ? 'Altın BYF' : pay === 50 ? 'yarı altın, yarı PPF' : 'PPF';
  const ap = ayPlani(p, V);
  const ayEtiket = ap ? kisaTarih(ap.date) + ' ay sonu kararı' : '';
  const sonrasi = ap && !D.isMonthEnd;
  const elde = V.hisseler.map((h) => h.code);
  const satis = [], tut = [];
  for (const h of V.hisseler) {
    const s = h.s;
    let neden = null;
    if (s && s.x) neden = 'EMA9, EMA21\'in altına indi';
    else if (ap && ap.sat.includes(h.code)) neden = (ap.ok ? 'Ay sonu listesinde yok' : 'Piyasa şartı bozuldu') ;
    if (neden) satis.push({ key: `SAT|${h.code}`, code: h.code, lot: h.lot, fiyat: s ? s.p : h.cost, tutar: h.lot * (s ? s.p : h.cost), neden, hedef });
    else tut.push(h);
  }
  const alis = [];
  let bosSlot = 0;
  if (ap && ap.ok) {
    const yeniAlinan = ap.cands.filter((c) => elde.includes(c.code) && !ap.haric.includes(c.code)).length;
    const gerek = Math.max(0, ap.slot - yeniAlinan);
    for (const x of ap.cands) {
      if (alis.length >= gerek) break;
      if (elde.includes(x.code) || ap.haric.includes(x.code) || ap.skips.includes(x.code)) continue;
      const st = D.stocks[x.code];
      if (sonrasi && st && st.x) continue; // ay sonundan sonra trendi bozulduysa alınmaz
      const fiyat = sonrasi && st ? st.p : x.price;
      const lot = Math.floor(ap.tutar / (fiyat * (1 + kom)));
      if (lot > 0) alis.push({ key: `AL|${x.code}`, code: x.code, rank: x.rank, yedek: x.rank > HISSE_SAYISI, fiyat, lot, tutar: lot * fiyat, etiket: sonrasi ? ayEtiket : '' });
    }
    bosSlot = gerek - alis.length;
  }
  // işlemlerden sonra hedef dağılım
  const hisseSonra = tut.reduce((a, h) => a + h.deger, 0) + alis.reduce((a, x) => a + x.tutar * (1 + kom), 0);
  const bosSonra = Math.max(0, V.toplam - hisseSonra - satis.reduce((a, x) => a + x.tutar * kom, 0));
  const altinHedef = bosSonra * pay / 100, ppfHedef = bosSonra - altinHedef;
  // boştaki parayı dengeleme: ay sonu kararından sonra bir kez; ay içinde sadece belirgin sapmada
  let transfer = null;
  const esik = Math.max(1000, V.toplam * 0.02), fark = altinHedef - V.altin;
  const ayIcinde = ap && !ap.trDone;
  if (gecerliAltinPayi() !== null && Math.abs(fark) > esik && (ayIcinde || Math.abs(fark) > Math.max(esik, bosSonra * 0.25))) {
    transfer = { key: `TR|${pay}`, yon: fark > 0 ? 'altina' : 'ppfye', tutar: Math.abs(fark), altinHedef, ppfHedef };
  }
  return { ap, satis, alis, tut, transfer, bosSlot, pay, hedef: { hisse: hisseSonra, altin: altinHedef, ppf: ppfHedef, toplam: V.toplam, n: tut.length + alis.length } };
}

/* ---------- işlem kaydı ---------- */
function islemKaydet(p, { tur, code, lot, fiyat, tarih, tutar }) {
  const kom = ayar.kom();
  if (tur === 'AL') {
    const tut = lot * fiyat, masraf = tut * kom;
    const h = p.holdings.find((x) => x.code === code);
    if (h && !h.eksik) { const l = h.lot + lot; h.cost = (h.lot * h.cost + tut + masraf) / l; h.lot = l; }
    else if (h) { h.lot = lot; h.cost = (tut + masraf) / lot; h.date = tarih; delete h.eksik; }
    else p.holdings.push({ code, lot, cost: (tut + masraf) / lot, date: tarih });
    bosParadanDus(p, tut + masraf);
    p.trades.unshift({ date: tarih, code, side: 'AL', lot, price: fiyat, amount: tut, fee: masraf });
  } else if (tur === 'SAT') {
    const h = p.holdings.find((x) => x.code === code); if (!h) return;
    lot = Math.min(lot, h.lot);
    const tut = lot * fiyat, masraf = tut * kom, kz = tut - masraf - lot * h.cost;
    h.lot -= lot; if (h.lot <= 0) p.holdings = p.holdings.filter((x) => x !== h);
    bosParayaEkle(p, tut - masraf, gecerliAltinPayi() ?? 0);
    p.trades.unshift({ date: tarih, code, side: 'SAT', lot, price: fiyat, amount: tut, fee: masraf, pl: kz });
  } else if (tur === 'ALTINA' || tur === 'PPFYE') {
    bosParaTazele(p);
    if (tur === 'ALTINA') { const x = Math.min(tutar, p.cash.ppf.tl); p.cash.ppf.tl -= x; p.cash.gold.tl += x; tutar = x; }
    else { const x = Math.min(tutar, p.cash.gold.tl); p.cash.gold.tl -= x; p.cash.ppf.tl += x; tutar = x; }
    p.trades.unshift({ date: tarih, code: tur === 'ALTINA' ? 'PPF → ALTIN' : 'ALTIN → PPF', side: 'TRANSFER', amount: tutar });
    if (p.ayPlan) p.ayPlan.trDone = true;
  }
}

/* ---------- aylık getiri (telefonda tutulan günlük kayıtlardan) ---------- */
function anlikKaydet(p, V) {
  const f = p.flows.reduce((a, x) => a + x.amount, 0);
  if (V.toplam > 0) { p.snaps[D.dataDate] = { v: Math.round(V.toplam), f: Math.round(f) }; pfYaz(p); }
}
function aylikGetiri(p, yil) {
  const g = Object.keys(p.snaps).sort();
  const sonuc = [];
  for (let m = 0; m < 12; m++) {
    const bas = `${yil}-${String(m + 1).padStart(2, '0')}-01`, son = `${yil}-${String(m + 1).padStart(2, '0')}-31`;
    const icinde = g.filter((d) => d >= bas && d <= son);
    if (!icinde.length) { sonuc.push(null); continue; }
    const once = g.filter((d) => d < bas);
    const a = once.length ? p.snaps[once[once.length - 1]] : p.snaps[icinde[0]];
    const b = p.snaps[icinde[icinde.length - 1]];
    if (!a.v || (a === b && !once.length)) { sonuc.push(null); continue; }
    sonuc.push(((b.v - (b.f - a.f)) / a.v - 1) * 100);
  }
  return sonuc;
}

/* ---------- ekranlar ---------- */
function tazelik() {
  return D.dataDate < beklenenVeriTarihi() ? `<div class="fresh old"><i></i>Veri eski · ${kisaTarih(D.dataDate)}</div>`
    : `<div class="fresh ok"><i></i>${D.updated.slice(11, 16)} · güncel</div>`;
}
function dagilimKarti(h, baslik) {
  const t = h.toplam || 1;
  const seg = [['Hisseler', h.hisse, 'var(--red)'], ['Altın BYF', h.altin, 'var(--gold)'], ['PPF', h.ppf, 'var(--plat)']];
  return `<div class="card"><div class="h2row"><span class="lbl">${baslik}</span><span class="small muted">${tl(h.toplam)}</span></div>
    <div class="stack">${seg.filter((x) => x[1] > 0.5).map((x) => `<i style="width:${x[1] / t * 100}%;background:${x[2]}"></i>`).join('')}</div>
    ${seg.map((x) => `<div class="row"><span><span style="color:${x[2]}">■</span> ${x[0]}${x[0] === 'Hisseler' && h.n !== undefined ? ` <span class="small muted">(${h.n} hisse)</span>` : ''}</span><span><b>${yuzde(x[1] / t * 100)}</b> <span class="sub small">· ${tl(x[1])}</span></span></div>`).join('')}</div>`;
}
function kurulumKarti() {
  return `<div class="card"><div class="lbl">BAŞLANGIÇ</div><div class="small sub" style="margin:6px 0 10px;line-height:1.5">Sisteme ayırdığın toplam parayı gir. Elinde hisse varsa sonra Portföy'den ekleyebilirsin.</div>
    ${kaydetSatiri('basIn', '', 'ör. 400.000', 'Toplam para (TL)', 'numeric')}
    <div class="small sub" style="margin-top:6px">Telefon değiştirdiysen yedeğini yükle:</div>
    <button class="btn ghost sm" style="margin-top:8px;width:100%" data-act="yedekYukle">YEDEĞİ YÜKLE</button>
    <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none"><span class="okmsg" id="yedekMsg"></span></div>`;
}

function ekranBugun() {
  const p = pfOku(), V = degerleme(p);
  anlikKaydet(p, V);
  const P = plan(p, V);
  const kalan = [...P.satis, ...P.alis, ...(P.transfer ? [P.transfer] : [])];
  // ilk görüldüğü andaki planı sakla, ilerleme için
  // ilerleme: ay sonu dönemi ya da günlük
  const ayAcik = P.ap && (D.isMonthEnd || P.alis.length || P.satis.some((x) => P.ap.sat.includes(x.code)) || isGunuFarki(P.ap.date, D.dataDate) <= 2);
  const pk = ayAcik ? 'ay-' + P.ap.date : D.dataDate;
  const atlanan = P.ap ? P.ap.skips.map((k) => 'AL|' + k) : [];
  const plananlar = new Set((p.plans[pk] || []).filter((k) => !atlanan.includes(k)));
  kalan.forEach((x) => plananlar.add(x.key));
  if (JSON.stringify([...plananlar]) !== JSON.stringify(p.plans[pk] || [])) {
    p.plans[pk] = [...plananlar];
    for (const k of Object.keys(p.plans)) if (k.replace('ay-', '') < iso(new Date(parseIso(D.dataDate).getTime() - 60 * 86400000))) delete p.plans[k];
    pfYaz(p);
  }
  const toplamIs = (p.plans[pk] || []).length;
  const biten = Math.max(0, toplamIs - kalan.length);
  const eski = D.dataDate < beklenenVeriTarihi();

  let h = head('BUGÜN', trTarih(D.dataDate, true), tazelik());
  if (eski) h += `<div class="banner red">${ICON.warn}<span>Bugünün verisi henüz gelmedi. Motor 19:30 ve 21:00'de tekrar dener; güncellenene kadar işlem yapma.</span></div>`;
  for (const w of D.warnings || []) h += `<div class="banner red">${ICON.warn}<span>${esc(w)}</span></div>`;
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  const eksik = p.holdings.filter((x) => x.eksik);
  if (eksik.length) h += `<div class="banner red">${ICON.warn}<span>${eksik.map((x) => x.code).join(', ')} için lot ve maliyet eksik. Portföy sekmesinden tamamla.</span></div>`;

  const ne = neZaman();
  const baslik = kalan.length ? `${ne}: ${kalan.length} İŞLEM` : toplamIs ? 'İŞLER TAMAM' : 'İŞLEM YOK';
  h += `<div class="hero"><div class="lbl">${D.isMonthEnd ? 'AY SONU KARARI' : ayAcik ? 'AY SONU KARARI · ' + kisaTarih(P.ap.date).toLocaleUpperCase('tr-TR') : 'BUGÜNÜN KARARI'}</div><div class="big">${baslik}</div>
    <div class="small sub" style="margin-top:8px">Portföy <b style="color:var(--txt)">${tl(V.toplam)}</b>${D.stocks && V.hisseler.length ? ` · bugün <span class="${gunlukFark(V) >= 0 ? 'up' : 'dn'}">${pct(gunlukFark(V))}</span>` : ''}</div>
    ${toplamIs ? `<div class="prog"><i style="width:${biten / toplamIs * 100}%"></i></div><div class="small sub">${biten}/${toplamIs} tamamlandı</div>` : ''}</div>`;

  h += `<div class="grid2">
    <div class="card stat"><div class="lbl">PİYASA ŞARTI</div><div class="v ${D.market.ok ? 'up' : 'dn'}">${D.market.ok ? '✓ Var' : '✕ Yok'}</div><div class="d">XU100 ortalamanın ${yuzde1(D.market.diffPct)} ${D.market.diffPct >= 0 ? 'üstünde' : 'altında'}</div></div>
    <div class="card stat"><div class="lbl">ALTIN TRENDİ</div><div class="v ${D.gold.today.up ? 'gold-t' : 'dn'}">${D.gold.today.up ? '✓ Yukarı' : '✕ Aşağı'}</div><div class="d">Gram altın ortalamanın ${yuzde1(D.gold.today.diffPct)} ${D.gold.today.diffPct >= 0 ? 'üstünde' : 'altında'}</div></div></div>`;

  h += dagilimKarti(kalan.length ? P.hedef : { hisse: V.hisse, altin: V.altin, ppf: V.ppf, toplam: V.toplam, n: V.hisseler.length }, kalan.length ? 'İŞLEMLERDEN SONRA HEDEF DAĞILIM' : 'ŞU ANKİ DAĞILIM');
  if (P.alis.length && P.ap.tutar < P.ap.hedefTutar * 0.98) h += `<div class="note">Boştaki para her alıma %10 (${tl(P.ap.hedefTutar)}) vermeye yetmiyor: kalan para alımlara eşit bölündü, her biri ≈ ${tl(P.ap.tutar)}. Eldeki hisseler satılıp dengelenmez.</div>`;
  if (P.bosSlot > 0 && P.ap && P.ap.ok && kalan.length) h += `<div class="note">Şartları geçen hisse sayısı ${HISSE_SAYISI}'dan az: ${P.bosSlot} hissenin payı boşta (${payYazi(P.pay)}) kalır.</div>`;
  if (gecerliAltinPayi() === null) h += `<div class="banner red">${ICON.warn}<span>İki koşul kuralı seçili ama ZP8'in 1 yıllık getirisi girilmemiş. Altın sekmesinden gir.</span></div>`;
  if (D.isMonthEnd) h += `<div class="banner red">${ICON.cal}<span>Ayın son işlem günü: yeni ayın kararları hazır.</span></div>`;

  if (kalan.length) {
    h += `<div class="h2row"><h2>${ne === 'BUGÜN' || ne === 'YARIN' ? ne : ne + ' GÜNÜ'} YAPILACAKLAR</h2><small>kapanışa yakın</small></div><div class="card tight">`;
    for (const s of P.satis) h += isSatiri('sat', 'SAT', s.code, `${num(s.lot)} lot · ≈ ${tl(s.tutar)} · ${s.neden}`, `Para → ${s.hedef}`, s.key);
    for (const a of P.alis) h += isSatiri('al', 'AL', a.code, `${num(a.lot)} lot · ≈ ${tl(a.tutar)} · ${num(a.fiyat, 2)} TL${a.yedek ? ' · yedekten' : ''}`, '', a.key, true);
    if (P.transfer) h += isSatiri('gold', 'GEÇİŞ', P.transfer.yon === 'altina' ? 'PPF → ALTIN' : 'ALTIN → PPF', `≈ ${tl(P.transfer.tutar)} · ${P.pay === 100 ? 'boştaki paranın tamamı altına' : P.pay === 0 ? 'boştaki paranın tamamı PPF\'ye' : 'boştaki para yarı yarıya'}`, P.transfer.yon === 'altina' ? 'PPF (ZP8) sat, ZGOLD al' : 'ZGOLD sat, PPF (ZP8) al', P.transfer.key);
    h += `</div>`;
    if (P.alis.length) h += `<div class="banner warn">${ICON.warn}<span>Almadan önce aracı kurum ekranında kontrol et: brüt takas, tek fiyat ya da Yakın İzleme Pazarı varsa <b>Atla</b>'ya bas, yerine sıradaki yedek gelir.</span></div>`;
  } else if (toplamIs) {
    h += `<div class="banner ok">${ICON.ok}<span><b>Bugünlük işler tamam.</b> Hepsi portföyüne işlendi.</span></div>`;
  }
  if (!V.hisseler.length && !P.alis.length && !D.isMonthEnd) h += `<div class="note">Hisse alımları ayın son işlem günü kapanışından sonra yapılır: ilk liste ${kisaTarih(D.nextMonthEnd)} akşamı çıkar.</div>`;
  if (P.tut.length) h += `<div class="pills" style="align-items:center"><span class="small muted">Elde, tut:</span>${P.tut.map((x) => `<span class="pill" style="font-weight:700;color:var(--txt)">${x.code}</span>`).join('')}</div>`;

  const gun = Math.round((parseIso(D.nextMonthEnd) - parseIso(bugunIso())) / 86400000);
  const aralik = parseIso(D.nextMonthEnd).getMonth() === 11;
  h += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;border-color:rgba(216,179,90,.28)">
    <div><div class="lbl">SIRADAKİ ÖNEMLİ GÜN</div><div style="font-weight:800;font-size:15px;margin-top:4px">${kisaTarih(D.nextMonthEnd)} · ay sonu${aralik ? ' + yıllık kontrol' : ''}</div>
    <div class="small sub" style="margin-top:4px">${aralik ? 'ZP8\'in 1 yıllık getirisini Altın sekmesine gir.' : 'Kapanıştan sonra yeni ayın listesi çıkar.'}</div></div>
    <div style="text-align:center;min-width:56px"><div style="font-family:var(--cond);font-size:44px;font-weight:800;line-height:1;color:var(--gold)">${Math.max(gun, 0)}</div><div class="small muted">gün</div></div></div>`;
  return h;
}
const yuzde1 = (x) => '%' + nf(1).format(Math.abs(x));
function gunlukFark(V) {
  let once = 0, simdi = 0;
  for (const h of V.hisseler) if (h.s && h.s.d !== null) { simdi += h.deger; once += h.deger / (1 + h.s.d / 100); }
  return once ? ((simdi - once) / (V.toplam - simdi + once)) * 100 : 0;
}
function isSatiri(cls, chip, baslik, detay, alt, key, atla = false) {
  return `<div class="row" style="align-items:flex-start"><div style="display:flex;gap:10px;align-items:flex-start;min-width:0"><span class="chip ${cls}">${chip}</span>
    <div style="min-width:0"><div class="code">${baslik}</div><div class="small sub">${detay}</div>${alt ? `<div class="small muted">${alt}</div>` : ''}</div></div>
    <div style="display:flex;flex-direction:column;gap:6px;align-items:stretch"><button class="btn xs" data-act="yaptim" data-key="${key}">✓ YAPTIM</button>${atla ? `<button class="btn xs ghost" data-act="atla" data-key="${key}">ATLA</button>` : ''}</div></div>`;
}

function ekranPortfoy() {
  const p = pfOku(), V = degerleme(p);
  let h = head('PORTFÖYÜM', `${trTarih(D.dataDate)} kapanışı`, `<button class="btn sm" data-act="yeniIslem">+ İŞLEM</button>`);
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  const kzAcik = V.hisseler.reduce((a, x) => a + (x.eksik ? 0 : x.kz), 0);
  const kzGer = p.trades.filter((t) => t.side === 'SAT' && t.date.slice(0, 4) === D.dataDate.slice(0, 4)).reduce((a, t) => a + (t.pl || 0), 0);
  const satisSay = p.trades.filter((t) => t.side === 'SAT' && t.date.slice(0, 4) === D.dataDate.slice(0, 4));
  h += `<div class="hero"><div class="lbl">PORTFÖY DEĞERİ</div><div class="big">${num(V.toplam)} <span style="font-size:20px;color:var(--sub)">TL</span></div>
    <div class="grid2" style="margin-top:12px"><div><div class="lbl" style="color:var(--mut)">AÇIK K/Z</div><div class="${kzAcik >= 0 ? 'up' : 'dn'}" style="font-weight:800;font-size:17px">${kzAcik >= 0 ? '+' : '−'}${tl(Math.abs(kzAcik))}</div></div>
    <div><div class="lbl" style="color:var(--mut)">GERÇEKLEŞEN ${D.dataDate.slice(0, 4)}</div><div class="${kzGer >= 0 ? 'up' : 'dn'}" style="font-weight:800;font-size:17px">${kzGer >= 0 ? '+' : '−'}${tl(Math.abs(kzGer))}</div><div class="small muted">${satisSay.length} satış · ${satisSay.filter((t) => t.pl > 0).length} kârlı</div></div></div></div>`;

  // aylık getiri
  const yil = Number(D.dataDate.slice(0, 4)), ag = aylikGetiri(p, yil);
  const varOlan = ag.filter((x) => x !== null);
  h += `<h2>AYLIK GETİRİ · ${yil}</h2>`;
  if (varOlan.length) {
    const mx = Math.max(5, ...varOlan.map(Math.abs)), K = 86 / mx;
    h += `<div class="card"><div class="mchart">${ag.map((v, i) => {
      if (v === null) return `<div><div class="mtop"></div><div class="mbase"></div><div class="mbot"><span class="small" style="color:#4A5058">–</span></div><div class="mlab">${AY3[i]}</div></div>`;
      const s = nf(1).format(Math.abs(v));
      return v >= 0 ? `<div><div class="mtop"><span class="mv up">${s}</span><i style="height:${Math.max(2, v * K)}px;background:var(--up)"></i></div><div class="mbase"></div><div class="mbot"></div><div class="mlab">${AY3[i]}</div></div>`
        : `<div><div class="mtop"></div><div class="mbase"></div><div class="mbot"><i style="height:${Math.max(2, -v * K * 0.45)}px;background:var(--dn)"></i><span class="mv dn">−${s}</span></div><div class="mlab">${AY3[i]}</div></div>`;
    }).join('')}</div><div class="note" style="margin-top:8px">Para ekleme ve çekmeler getiriden ayrılır. PPF bakiyesi yıllık getiri tahminiyle hesaplanır.</div></div>`;
  } else h += `<div class="card note">Grafik, uygulamayı kullandıkça dolacak: her gün açtığında o günün portföy değeri kaydedilir.</div>`;

  h += `<h2>HİSSELER</h2>`;
  h += V.hisseler.length ? `<div class="card tight">${V.hisseler.map((x) => {
    const s = x.s;
    const durum = !s ? '<span class="chip tut">VERİ YOK</span>' : s.x ? '<span class="chip sat">YARIN SAT</span>' : '<span class="chip al">TUT</span>';
    const emaFark = s && s.e21 ? (s.e9 / s.e21 - 1) * 100 : null;
    return `<div class="row" style="align-items:flex-start"><div style="min-width:0"><div class="code">${x.code} <span class="small muted" style="font-weight:500">${x.eksik ? 'lot/maliyet eksik' : num(x.lot) + ' lot · maliyet ' + num(x.cost, 2)}</span></div>
      <div class="small sub">${s ? 'son ' + num(s.p, 2) + ' · bugün <span class="' + (s.d >= 0 ? 'up' : 'dn') + '">' + pct(s.d) + '</span>' : ''}${emaFark !== null ? ' · EMA ' + (emaFark >= 0 ? 'üstte' : 'altta') : ''}</div></div>
      <div style="text-align:right;white-space:nowrap"><div style="font-weight:800">${x.eksik ? '–' : tl(x.deger)}</div><div class="small ${x.kz >= 0 ? 'up' : 'dn'}" style="font-weight:700">${x.eksik ? '' : (x.kz >= 0 ? '+' : '−') + tl(Math.abs(x.kz)) + ' · ' + pct(x.kzPct)}</div>
      <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px">${durum}<button class="btn xs ghost" data-act="duzenle" data-kod="${x.code}">DÜZENLE</button></div></div></div>`;
  }).join('')}</div>` : `<div class="card note">Elinde hisse yok.</div>`;

  h += `<h2>BOŞTAKİ PARA</h2><div class="card tight">
    <div class="row"><span><span style="color:var(--plat)">■</span> PPF · ZP8 <span class="small muted">(tahmini)</span></span><b>${tl(V.ppf)}</b></div>
    <div class="row"><span><span style="color:var(--gold)">■</span> Altın BYF · ZGOLD</span><b>${tl(V.altin)}</b></div>
    <div class="row"><span class="small sub">Kurala göre şu an</span><span class="small" style="font-weight:700">${payYazi(gecerliAltinPayi())}</span></div></div>
    <div class="grid2"><button class="btn ghost sm" data-act="bakiye">BAKİYEYİ DÜZELT</button><button class="btn ghost sm" data-act="akis">PARA EKLE / ÇEK</button></div>`;

  if (p.trades.length) h += `<h2>SON İŞLEMLER</h2><div class="card tight">${p.trades.slice(0, 12).map((t) => `<div class="row"><div><span class="small muted">${kisaTarih(t.date)}</span> <b>${esc(t.code)}</b> <span class="small sub">${t.side === 'TRANSFER' ? tl(t.amount) : t.side + ' · ' + num(t.lot) + ' lot · ' + num(t.price, 2)}</span></div>${t.side === 'SAT' ? `<span class="small ${t.pl >= 0 ? 'up' : 'dn'}" style="font-weight:700">${t.pl >= 0 ? '+' : '−'}${tl(Math.abs(t.pl))}</span>` : ''}</div>`).join('')}</div>`;

  h += `<h2>AYARLAR VE YEDEK</h2><div class="card" style="display:flex;flex-direction:column;gap:12px">
    ${kaydetSatiri('komIn', String(store.get('kom', 0.2)).replace('.', ','), 'ör. 0,2', 'İşlem maliyeti (%, komisyon + fark)')}
    <div class="grid2"><button class="btn ghost sm" data-act="yedekAl">YEDEK AL</button><button class="btn ghost sm" data-act="yedekYukle">YEDEĞİ YÜKLE</button></div>
    <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none">
    <div class="note">Portföyün sadece bu telefonda saklanır. Ayda bir yedek al; telefon değişirse yedeği yükleyerek devam edersin.</div>
    <span class="okmsg" id="yedekMsg"></span></div>`;
  return h;
}

function listeSatirlari(liste, elde) {
  const mx = Math.sqrt(Math.max(...liste.top.map((x) => x.mom), 1));
  return liste.top.map((x) => `<div class="row" style="align-items:center">
      <span class="small muted" style="width:18px;text-align:right">${x.rank}</span>
      <div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px"><span class="code">${x.code}</span><span class="tag ${elde.includes(x.code) ? 'elde' : 'yeni'}">${elde.includes(x.code) ? 'Elde' : 'Yeni'}</span></div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div class="mbar"><i style="width:${Math.max(6, Math.round(Math.sqrt(Math.max(x.mom, 0)) / mx * 100))}%"></i></div><span class="small" style="font-weight:700;color:var(--gold);width:64px;text-align:right">${pct(x.mom)}</span></div></div>
      <span class="sub small" style="width:60px;text-align:right">${num(x.price, 2)}</span></div>`).join('');
}
function ekranListe() {
  const elde = pfOku().holdings.map((x) => x.code);
  const L = D.isMonthEnd ? D.list : D.lastMonthEndList;
  const ok = D.isMonthEnd ? D.market.ok : L.marketOk;
  let h = head('AY SONU LİSTESİ', `${trTarih(L.date)} · ${L.scanned} hisse tarandı · ${L.eligible} uygun`);
  h += `<div class="pills">${['Hacimde ilk 150', 'SMA200 üstünde', 'EMA9 > EMA21', 'Tavan/taban ≤ 1', 'XU100 > SMA200 ' + (ok ? '✓' : '✕')].map((t) => `<span class="pill">${t}</span>`).join('')}</div>`;
  if (!ok) h += `<div class="banner red">${ICON.warn}<span>Piyasa şartı yok: bu listeden alım yapılmaz. Liste sadece bilgi için.</span></div>`;
  else if (D.isMonthEnd) h += `<div class="banner red">${ICON.cal}<span>Bu ayın listesi. Yeni hisseleri ertesi işlem günü al.</span></div>`;
  h += L.top.length ? `<div class="card tight"><div class="row" style="border:0;padding:10px 0 4px"><span class="lbl" style="color:var(--gold)">HİSSE · 12-1 MOMENTUM</span><span class="lbl" style="color:var(--gold)">FİYAT</span></div>${listeSatirlari(L, elde)}</div>`
    : `<div class="card note">Şartları geçen hisse yok.</div>`;
  if (L.reserve.length) h += `<h2>YEDEKLER</h2><div class="card tight">${L.reserve.map((x) => `<div class="row"><span class="small muted" style="width:18px;text-align:right">${x.rank}</span><span class="code" style="flex:1">${x.code}</span><span class="small" style="color:var(--gold)">${pct(x.mom)}</span><span class="sub small" style="width:60px;text-align:right">${num(x.price, 2)}</span></div>`).join('')}</div>`;
  if (!D.isMonthEnd) h += `<details class="card"><summary style="cursor:pointer;font-family:var(--cond);font-weight:800;letter-spacing:1px">BUGÜNKÜ SIRALAMA (BİLGİ)</summary>
      <div class="note" style="margin:8px 0">${trTarih(D.list.date)} kapanışına göre. İşlem sadece ayın son işlem günü yapılır.</div>
      ${D.list.top.length ? listeSatirlari(D.list, elde) : '<div class="note">Şartları geçen hisse yok.</div>'}</details>`;
  h += `<div class="note">Listedeki bir hissede tedbir varsa atla, sıradaki yedeği al. 12-1 momentum: 21 gün önceki kapanış ÷ 252 gün önceki kapanış − 1.</div>`;
  return h;
}

function grafik(c) {
  const W = 326, H = 140, all = c.gram.concat(c.sma).filter((x) => x !== null);
  const lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.02;
  const pts = (a) => a.map((v, i) => v === null ? null : `${(i * W / (a.length - 1)).toFixed(1)},${(H - (v - lo) / (hi - lo) * H).toFixed(1)}`).filter(Boolean).join(' ');
  const son = c.gram[c.gram.length - 1];
  return `<svg viewBox="0 0 ${W} ${H + 18}" width="100%" role="img" aria-label="Gram altın ve 200 günlük ortalaması">
    <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8B35A" stop-opacity=".28"/><stop offset="1" stop-color="#D8B35A" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="rgba(255,255,255,.08)"/>
    <polygon points="${pts(c.gram)} ${W},${H} 0,${H}" fill="url(#ga)"/>
    <polyline points="${pts(c.sma)}" fill="none" stroke="#E10600" stroke-width="1.6" stroke-dasharray="4 4"/>
    <polyline points="${pts(c.gram)}" fill="none" stroke="#D8B35A" stroke-width="2.2"/>
    <circle cx="${W - 2}" cy="${(H - (son - lo) / (hi - lo) * H).toFixed(1)}" r="4" fill="#D8B35A"/>
    <text x="0" y="${H + 15}" fill="#8E959E" font-size="11">${kisaTarih(c.from)}</text>
    <text x="${W}" y="${H + 15}" fill="#8E959E" font-size="11" text-anchor="end">${kisaTarih(c.to)}</text></svg>`;
}
function ekranAltin() {
  const G = D.gold, kural = ayar.kural(), ppf = ayar.ppf12();
  const p = pfOku(), V = degerleme(p);
  const ay = AYLAR[parseIso(D.dataDate).getMonth()];
  const simdiki = altinPayi(G.lastMonthEnd), yeni = D.isMonthEnd ? altinPayi(G.today) : null;
  let h = head('ALTIN &amp; PPF', `Boştaki para nerede duracak · ${trTarih(D.dataDate)}`);
  h += `<div class="hero gold"><div class="lbl">${ay.toLocaleUpperCase('tr-TR')} KARARI</div>
    <div class="big" style="color:var(--goldt)">${payYazi(simdiki).toLocaleUpperCase('tr-TR')}</div>
    <div class="small sub" style="margin-top:4px">${kisaTarih(G.lastMonthEnd.date)} kapanışına göre verildi, ay boyunca geçerli.</div>
    <div class="grid3" style="margin-top:12px;font-size:12px;color:#B9A57A">
      <div>Gram altın<div style="font-size:17px;font-weight:800;color:#fff;margin-top:2px">${num(G.today.gram)}</div></div>
      <div>SMA200<div style="font-size:17px;font-weight:800;color:#fff;margin-top:2px">${num(G.today.sma200)}</div></div>
      <div>Fark<div style="font-size:17px;font-weight:800;color:var(--goldt);margin-top:2px">${pct(G.today.diffPct)}</div></div></div></div>`;
  if (yeni !== null && D.isMonthEnd) h += `<div class="banner gold">${ICON.gold}<div><div style="font-weight:800;color:var(--goldt)">Yeni ay kararı: ${payYazi(yeni)}</div><div class="small sub">Bugünkü kapanışa göre; ertesi işlem günü uygula.</div></div></div>`;
  if (V.toplam > 0) h += `<div class="card tight"><div class="row"><span><span style="color:var(--plat)">■</span> PPF bakiyen</span><b>${tl(V.ppf)}</b></div><div class="row"><span><span style="color:var(--gold)">■</span> Altın BYF bakiyen</span><b>${tl(V.altin)}</b></div></div>`;
  h += `<div class="card"><div style="display:flex;gap:14px;font-size:12px;color:var(--sub);margin-bottom:10px"><span><span style="color:var(--gold)">━</span> Gram altın (TL)</span><span><span style="color:var(--red)">┅</span> 200 günlük ortalama</span></div>${grafik(G.chart)}</div>`;
  h += `<div class="card"><div class="lbl" style="margin-bottom:8px">KURAL</div>
    <div class="seg"><button class="${kural === 'SMA200' ? 'on' : ''}" data-act="kural" data-v="SMA200">SMA200 · AY SONU</button><button class="${kural === 'IKI' ? 'on' : ''}" data-act="kural" data-v="IKI">İKİ KOŞUL</button></div>
    <div class="note" style="margin-top:10px;color:var(--sub)">${kural === 'SMA200'
      ? 'Ayın son işlem günü gram altın 200 günlük ortalamanın üstündeyse boştaki paranın tamamı altın BYF\'de, değilse PPF\'de. Karar ay boyunca değişmez.'
      : 'Ay sonunda iki koşula bakılır: altın SMA200 üstünde mi, son 12 ayda PPF\'yi geçti mi? İkisi evet: %100 altın · biri: %50 altın + %50 PPF · hiçbiri: %100 PPF.'}</div></div>`;
  const fark = ppf !== null ? (G.today.ret12m - ppf) * 0.825 : null;
  const aralik = parseIso(D.dataDate).getMonth() === 11;
  h += `<div class="card" style="display:flex;flex-direction:column;gap:10px${aralik ? ';border-color:rgba(216,179,90,.35)' : ''}">
    <div class="h2row"><h2 style="margin:0;font-size:20px">YILLIK KONTROL</h2><small>Aralık'ın son işlem günü</small></div>
    ${kaydetSatiri('ppfIn', ppf !== null ? String(ppf).replace('.', ',') : '', 'ör. 46,9', 'ZP8\'in son 1 yıllık getirisi (%)')}
    <div class="small sub">Gram altın 12 ay: <b>${pct(G.today.ret12m)}</b>${fark !== null ? ` · stopaj sonrası fark: <b class="${fark < -15 ? 'dn' : ''}">${fark >= 0 ? '+' : '−'}${num(Math.abs(fark), 1)} puan</b>` : ''}</div>
    ${fark !== null ? `<div class="note" style="color:var(--sub)">${fark < -15 ? 'Altın 15 puandan fazla geride: gelecek yıl <b>İki koşul</b> kuralı.' : 'Fark eşiğin içinde: gelecek yıl <b>SMA200</b> kuralı devam.'} (Asıl karar Aralık'ın son işlem günü verilir.)</div>` : '<div class="note">Altın, stopaj sonrası PPF\'nin 15 puandan fazla gerisindeyse gelecek yıl "İki koşul" kuralına geçilir. Bu değer PPF bakiyenin tahmini için de kullanılır.</div>'}</div>`;
  h += `<div class="card tight"><div class="row"><span class="sub small">ALTINS1 kullanılabilir sınır</span><b>${num(G.altins1Limit, 2)} TL altı</b></div>
    <div class="row"><span class="sub small">Altın BYF / PPF</span><b>ZGOLD veya GLDTR / ZP8</b></div></div>`;
  return h;
}

/* ---------- alt pencere (işlem, düzenleme, bakiye) ---------- */
let SHEET = null;
function pencereAc(tip, veri) { SHEET = { tip, veri }; pencereCiz(); }
function pencereKapat() { SHEET = null; const s = document.getElementById('sheet'); if (s) s.remove(); }
function pencereCiz() {
  let s = document.getElementById('sheet');
  if (!s) { s = document.createElement('div'); s.id = 'sheet'; document.body.appendChild(s); }
  const { tip, veri } = SHEET; const kom = ayar.kom();
  let ic = '';
  if (tip === 'islem') {
    const fiyatTxt = veri.fiyat ? String(veri.fiyat).replace('.', ',') : '';
    ic = `<h3>${veri.tur === 'AL' ? 'ALIŞI KAYDET' : 'SATIŞI KAYDET'}</h3>
      ${veri.sabitKod ? `<div class="code" style="font-size:22px">${veri.code}</div>` : `<div class="seg"><button class="${veri.tur === 'AL' ? 'on' : ''}" data-act="turSec" data-v="AL">AL</button><button class="${veri.tur === 'SAT' ? 'on' : ''}" data-act="turSec" data-v="SAT">SAT</button></div>
      <label class="f">Hisse kodu<input class="in" id="shKod" value="${veri.code || ''}" autocapitalize="characters" style="text-transform:uppercase" maxlength="6"></label>`}
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.lot || ''}"></label><label class="f">Fiyat (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${fiyatTxt}"></label></div>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${veri.tarih || bugunIso()}"></label>
      <div class="small sub">Masraf %${nf(2).format(kom * 100)} olarak hesaplanır. Gerçekleşen lot ve fiyatı yaz.</div>`;
  } else if (tip === 'transfer') {
    ic = `<h3>${veri.yon === 'altina' ? 'PPF → ALTIN BYF' : 'ALTIN BYF → PPF'}</h3>
      <label class="f">Aktarılan tutar (TL)<input class="in" id="shTutar" inputmode="decimal" value="${Math.round(veri.tutar)}"></label>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${bugunIso()}"></label>`;
  } else if (tip === 'duzenle') {
    ic = `<h3>${veri.code} · DÜZENLE</h3>
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.eksik ? '' : veri.lot}"></label><label class="f">Ortalama maliyet (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${veri.eksik ? '' : String(Math.round(veri.cost * 100) / 100).replace('.', ',')}"></label></div>
      <div class="small sub">Satış yaptıysan "+ İŞLEM" ile SAT kaydı gir; burası sadece düzeltme içindir.</div>
      <button class="btn ghost sm" data-act="hisseSil">HİSSEYİ PORTFÖYDEN KALDIR</button>`;
  } else if (tip === 'bakiye') {
    ic = `<h3>BAKİYEYİ DÜZELT</h3><div class="small sub">Aracı kurum ekranındaki güncel tutarları yaz.</div>
      <label class="f">PPF (ZP8) bakiyesi (TL)<input class="in" id="shPpf" inputmode="decimal" value="${Math.round(veri.ppf)}"></label>
      <label class="f">Altın BYF bakiyesi (TL)<input class="in" id="shAltin" inputmode="decimal" value="${Math.round(veri.altin)}"></label>`;
  } else if (tip === 'akis') {
    ic = `<h3>PARA EKLE / ÇEK</h3>
      <div class="seg"><button class="${veri.yon !== 'cek' ? 'on' : ''}" data-act="akisYon" data-v="ekle">EKLE</button><button class="${veri.yon === 'cek' ? 'on' : ''}" data-act="akisYon" data-v="cek">ÇEK</button></div>
      <label class="f">Tutar (TL)<input class="in" id="shTutar" inputmode="decimal"></label>
      <div class="small sub">Eklenen para kurala göre boştaki paraya (${payYazi(gecerliAltinPayi())}) gider. Getiri hesabında ayrı tutulur.</div>`;
  } else if (tip === 'yedekOnay') {
    ic = `<h3>YEDEĞİ YÜKLE</h3><div class="small sub" style="line-height:1.5">Yedekteki portföy yüklenecek ve telefondaki mevcut portföyün yerini alacak.</div>`;
  }
  s.innerHTML = `<div class="sheet-bg" data-act="kapat"></div><div class="sheet" role="dialog" aria-modal="true">${ic}
    <div class="msg dn small" id="shMsg"></div>
    <div class="grid2"><button class="btn ghost" data-act="kapat">VAZGEÇ</button><button class="btn" data-act="shKaydet">${tip === 'yedekOnay' ? 'YÜKLE' : 'KAYDET'}</button></div></div>`;
}
function pencereKaydet() {
  const { tip, veri } = SHEET; const p = pfOku();
  const v = (id) => (document.getElementById(id) || {}).value;
  const hata = (m) => { document.getElementById('shMsg').textContent = m; };
  if (tip === 'islem') {
    const code = veri.sabitKod ? veri.code : String(v('shKod') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const lot = sayiOku(v('shLot')), fiyat = sayiOku(v('shFiyat')), tarih = v('shTarih') || bugunIso();
    if (!code) return hata('Hisse kodunu yaz.');
    if (!D.stocks[code] && veri.tur === 'AL') return hata(`${code} bulunamadı. Kodu kontrol et.`);
    if (!lot || lot <= 0 || !fiyat || fiyat <= 0) return hata('Lot ve fiyatı yaz.');
    if (veri.tur === 'SAT' && !p.holdings.find((x) => x.code === code)) return hata(`${code} portföyünde yok.`);
    islemKaydet(p, { tur: veri.tur, code, lot: Math.round(lot), fiyat, tarih });
  } else if (tip === 'transfer') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    islemKaydet(p, { tur: veri.yon === 'altina' ? 'ALTINA' : 'PPFYE', tutar: t, tarih: v('shTarih') || bugunIso() });
  } else if (tip === 'duzenle') {
    const h = p.holdings.find((x) => x.code === veri.code); const lot = sayiOku(v('shLot')), cost = sayiOku(v('shFiyat'));
    if (!lot || lot <= 0 || !cost || cost <= 0) return hata('Lot ve maliyeti yaz.');
    h.lot = Math.round(lot); h.cost = cost; delete h.eksik;
  } else if (tip === 'bakiye') {
    const a = sayiOku(v('shPpf')), b = sayiOku(v('shAltin'));
    if (a === null || b === null || a < 0 || b < 0) return hata('İki tutarı da yaz (yoksa 0).');
    p.cash.ppf = { tl: a, date: D.dataDate }; p.cash.gold = { tl: b, gram: D.gold.today.gram };
  } else if (tip === 'akis') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    const tutar = veri.yon === 'cek' ? -t : t;
    if (tutar > 0) bosParayaEkle(p, tutar, gecerliAltinPayi() ?? 0); else bosParadanDus(p, -tutar);
    p.flows.push({ date: D.dataDate, amount: tutar });
  } else if (tip === 'yedekOnay') {
    store.set('pf', veri.pf); if (veri.ayar) for (const [k, x] of Object.entries(veri.ayar)) store.set(k, x);
    pencereKapat(); ciz(); return;
  }
  pfYaz(p); pencereKapat(); ciz();
}

/* ---------- yönlendirme ve olaylar ---------- */
const EKRAN = { bugun: ekranBugun, portfoy: ekranPortfoy, liste: ekranListe, altin: ekranAltin };
function ciz() {
  const tab = (location.hash || '#bugun').slice(1);
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (EKRAN[tab] ? tab : 'bugun')));
  if (!D) { $app.innerHTML = head('BUGÜN', '') + '<div class="banner red">Veri yüklenemedi. İnternet bağlantını kontrol et.</div>'; return; }
  $app.innerHTML = (EKRAN[tab] || ekranBugun)();
}
window.addEventListener('hashchange', () => { ciz(); window.scrollTo(0, 0); });

function mesaj(id, metin, hata = false) {
  const m = document.getElementById(id); if (!m) return;
  m.textContent = metin; m.className = 'okmsg ' + (hata ? 'dn' : 'up');
  setTimeout(() => { if (m) m.textContent = ''; }, 2500);
}
function alanKaydet(id) {
  const val = (document.getElementById(id) || {}).value;
  if (id === 'basIn') {
    const t = sayiOku(val); if (!t || t <= 0) return mesaj(id + 'Msg', 'Tutarı yaz.', true);
    const p = pfOku(); bosParayaEkle(p, t, gecerliAltinPayi() ?? 0); p.flows.push({ date: D.dataDate, amount: t }); pfYaz(p);
    ciz(); return;
  }
  if (id === 'ppfIn') {
    const s = String(val || '').trim(), x = sayiOku(s);
    if (s && x === null) return mesaj(id + 'Msg', 'Sayı yaz, ör. 46,9', true);
    store.set('ppf12', s ? x : null); ciz(); mesaj(id + 'Msg', 'Kaydedildi ✓'); return;
  }
  if (id === 'komIn') {
    const x = sayiOku(val); if (x === null || x < 0 || x > 2) return mesaj(id + 'Msg', '0 ile 2 arasında bir oran yaz.', true);
    store.set('kom', x); mesaj(id + 'Msg', 'Kaydedildi ✓'); return;
  }
}
function yedekAl() {
  const veri = { app: 'bist-momentum', v: 2, tarih: new Date().toISOString(), pf: pfOku(), ayar: { goldRule: ayar.kural(), ppf12: ayar.ppf12(), kom: store.get('kom', 0.2) } };
  const blob = new Blob([JSON.stringify(veri)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bist-momentum-yedek-${bugunIso()}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  mesaj('yedekMsg', 'Yedek indirildi ✓');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'kaydet') return alanKaydet(b.dataset.id);
  if (act === 'kural') { store.set('goldRule', b.dataset.v); return ciz(); }
  if (act === 'kapat') return pencereKapat();
  if (act === 'shKaydet') return pencereKaydet();
  if (act === 'turSec') { SHEET.veri.tur = b.dataset.v; SHEET.veri.code = (document.getElementById('shKod') || {}).value; return pencereCiz(); }
  if (act === 'akisYon') { SHEET.veri.yon = b.dataset.v; return pencereCiz(); }
  if (act === 'yeniIslem') return pencereAc('islem', { tur: 'AL' });
  if (act === 'bakiye') { const V = degerleme(pfOku()); return pencereAc('bakiye', { ppf: V.ppf, altin: V.altin }); }
  if (act === 'akis') return pencereAc('akis', { yon: 'ekle' });
  if (act === 'duzenle') { const h = pfOku().holdings.find((x) => x.code === b.dataset.kod); return pencereAc('duzenle', { ...h }); }
  if (act === 'hisseSil') { const p = pfOku(); p.holdings = p.holdings.filter((x) => x.code !== SHEET.veri.code); pfYaz(p); pencereKapat(); return ciz(); }
  if (act === 'yedekAl') return yedekAl();
  if (act === 'yedekYukle') return document.getElementById('yedekDosya').click();
  if (act === 'atla') {
    const p = pfOku(); const kod = b.dataset.key.split('|')[1];
    if (p.ayPlan) { p.ayPlan.skips.push(kod); pfYaz(p); }
    return ciz();
  }
  if (act === 'yaptim') {
    const p = pfOku(), V = degerleme(p), P = plan(p, V), key = b.dataset.key;
    const s = P.satis.find((x) => x.key === key); if (s) return pencereAc('islem', { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.fiyat, sabitKod: true });
    const a = P.alis.find((x) => x.key === key); if (a) return pencereAc('islem', { tur: 'AL', code: a.code, lot: a.lot, fiyat: a.fiyat, sabitKod: true });
    if (P.transfer && P.transfer.key === key) return pencereAc('transfer', { ...P.transfer });
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'yedekDosya' || !e.target.files.length) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const v = JSON.parse(r.result);
      if (v.app !== 'bist-momentum' || !v.pf) throw new Error('biçim');
      pencereAc('yedekOnay', { pf: v.pf, ayar: v.ayar || null });
    } catch (err) { mesaj('yedekMsg', 'Bu dosya bir BIST Momentum yedeği değil.', true); }
  };
  r.readAsText(e.target.files[0]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('.inrow input')) { const btn = e.target.parentElement.querySelector('[data-act="kaydet"]'); if (btn) btn.click(); }
});

(async function basla() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await veriYukle(); ciz();
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && !SHEET) { await veriYukle(); ciz(); }
  });
})();
