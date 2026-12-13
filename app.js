/* BIST Momentum – uygulama (Aşama 1)
   data.json'u okur, kuralları ekranda gösterir. Kişisel ayarlar sadece bu telefonda saklanır. */
'use strict';

const TATILLER = new Set([
  '2026-01-01','2026-03-20','2026-04-23','2026-05-01','2026-05-19','2026-05-27','2026-05-28','2026-05-29',
  '2026-07-15','2026-10-29','2027-01-01','2027-03-09','2027-03-10','2027-03-11','2027-04-23','2027-05-17',
  '2027-05-18','2027-05-19','2027-07-15','2027-08-30','2027-10-29'
]);
const AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const GUNLER = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];

/* ---------- yardımcılar ---------- */
const $app = document.getElementById('app');
const nf = (d) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (x, d = 0) => (x === null || x === undefined || isNaN(x)) ? '–' : nf(d).format(x);
const pct = (x, d = 1) => (x === null || x === undefined) ? '–' : (x >= 0 ? '+%' : '−%') + nf(d).format(Math.abs(x));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const trTarih = (s, gun = false) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}` + (gun ? ` · ${GUNLER[d.getDay()]}` : ''); };
const kisaTarih = (s) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]}`; };
const isGunu = (d) => d.getDay() > 0 && d.getDay() < 6 && !TATILLER.has(iso(d));
function trSimdi() { // Türkiye saati (UTC+3)
  const n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 180) * 60000);
}
function beklenenVeriTarihi() {
  const n = trSimdi(); let d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const dk = n.getHours() * 60 + n.getMinutes();
  if (!(isGunu(d) && dk >= 19 * 60 + 15)) { do { d.setDate(d.getDate() - 1); } while (!isGunu(d)); }
  return iso(d);
}
const store = {
  get(k, def) { try { const v = localStorage.getItem('bm.' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('bm.' + k, JSON.stringify(v)); } catch (e) { /* depolama yoksa yok say */ } }
};
const ICON = {
  cal: '<svg viewBox="0 0 24 24" stroke="#FF4A3D"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" stroke="#F5B84A"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  gold: '<svg viewBox="0 0 24 24" stroke="#D8B35A" style="width:26px;height:26px"><path d="M4 18h16l-3-8H7z"/><path d="M9 10l1.5-4h3L15 10"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="#D8B35A" stroke-width="1.6" style="width:44px;height:44px"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>'
};
const brand = '<div class="brand"><span class="badge"><span>BM</span></span>BIST MOMENTUM</div>';
function head(baslik, alt, sag = '') {
  return `<div class="head"><div>${brand}<h1>${baslik}</h1><div class="subt">${alt}</div></div>${sag}</div>`;
}

/* ---------- veri ---------- */
let D = null;
async function veriYukle() {
  try {
    const r = await fetch('data.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    D = await r.json();
    store.set('lastData', D);
  } catch (e) {
    D = store.get('lastData', null);
  }
}

/* ---------- kurallar ---------- */
function altinPayi(snap) { // boştaki paranın yüzde kaçı altında durur
  const kural = store.get('goldRule', 'SMA200');
  if (kural === 'SMA200') return { pay: snap.up ? 100 : 0, kural };
  const ppf = store.get('ppf12', null);
  if (ppf === null) return { pay: null, kural, eksik: true, k1: snap.up };
  const k2 = snap.ret12m > ppf;
  return { pay: (snap.up ? 50 : 0) + (k2 ? 50 : 0), kural, k1: snap.up, k2 };
}
const payYazi = (p) => p === null ? 'PPF getirisini gir' : p === 100 ? 'Altın BYF' : p === 50 ? '%50 altın + %50 PPF' : 'PPF';

function kararlar() {
  const elde = store.get('holdings', []);
  const sermaye = store.get('capital', null);
  const listeKod = D.market.ok ? D.list.top.map((x) => x.code) : [];
  const sat = [], al = [], tut = [], yok = [];
  for (const k of elde) {
    const s = D.stocks[k];
    if (!s) { yok.push(k); continue; }
    if (s.x) sat.push({ code: k, neden: 'EMA9, EMA21\'in altına indi', p: s.p });
    else if (D.isMonthEnd && !listeKod.includes(k)) sat.push({ code: k, neden: D.market.ok ? 'Ay sonu listesinde yok' : 'Piyasa şartı bozuldu', p: s.p });
    else tut.push(k);
  }
  if (D.isMonthEnd && D.market.ok) {
    for (const x of D.list.top) if (!elde.includes(x.code)) al.push({ ...x, lot: sermaye ? Math.floor(sermaye * 0.10 / x.price) : null });
  }
  const simdiki = altinPayi(D.gold.lastMonthEnd);
  const yeni = D.isMonthEnd ? altinPayi(D.gold.today) : null;
  const altinDegisim = yeni && yeni.pay !== null && simdiki.pay !== null && yeni.pay !== simdiki.pay ? { eski: simdiki.pay, yeni: yeni.pay } : null;
  return { elde, sermaye, sat, al, tut, yok, simdiki, yeni, altinDegisim };
}

/* ---------- ekranlar ---------- */
function tazelik() {
  const eski = D.dataDate < beklenenVeriTarihi();
  return eski ? `<div class="fresh old"><i></i>Veri eski · ${kisaTarih(D.dataDate)}</div>`
              : `<div class="fresh ok"><i></i>${D.updated.slice(11, 16)} · güncel</div>`;
}

function ekranBugun() {
  const K = kararlar();
  const n = K.sat.length + K.al.length + (K.altinDegisim ? 1 : 0);
  const eski = D.dataDate < beklenenVeriTarihi();
  let h = head('BUGÜN', trTarih(D.dataDate, true), tazelik());
  if (eski) h += `<div class="banner red">${ICON.warn}<span>Bugünün verisi henüz gelmedi. Motor 19:30 ve 21:00'de tekrar dener; güncellenene kadar işlem yapma.</span></div>`;
  for (const w of D.warnings || []) h += `<div class="banner red">${ICON.warn}<span>${esc(w)}</span></div>`;

  h += `<div class="hero"><div class="lbl">${D.isMonthEnd ? 'AY SONU KARARI' : 'BUGÜNÜN DURUMU'}</div>
    <div class="big">${n ? `YARIN: ${n} İŞLEM` : 'İŞLEM YOK'}</div>
    <div class="small sub" style="margin-top:8px">${n ? 'Ertesi işlem günü, kapanışa yakın uygula.' : (K.elde.length ? 'Elindeki hisselerde çıkış sinyali yok.' : 'Elinde hisse yok.') + ' Boştaki para: ' + payYazi(K.simdiki.pay) + '.'}</div></div>`;

  h += `<div class="grid2">
    <div class="card stat"><div class="lbl">PİYASA ŞARTI</div><div class="v ${D.market.ok ? 'up' : 'dn'}">${D.market.ok ? '✓ Var' : '✕ Yok'}</div><div class="d">XU100 ortalamanın ${pct(Math.abs(D.market.diffPct)).replace(/^[+−]/, '')} ${D.market.diffPct >= 0 ? 'üstünde' : 'altında'}</div></div>
    <div class="card stat"><div class="lbl">ALTIN TRENDİ</div><div class="v ${D.gold.today.up ? 'gold-t' : 'dn'}">${D.gold.today.up ? '✓ Yukarı' : '✕ Aşağı'}</div><div class="d">Gram altın ortalamanın ${pct(Math.abs(D.gold.today.diffPct)).replace(/^[+−]/, '')} ${D.gold.today.diffPct >= 0 ? 'üstünde' : 'altında'}</div></div>
  </div>`;

  if (D.isMonthEnd) h += `<div class="banner red">${ICON.cal}<span>Ayın son işlem günü: yeni ayın kararları hazır.</span></div>`;

  if (n || K.tut.length) {
    h += `<div class="h2row"><h2>YARIN YAPILACAKLAR</h2><small>kapanışa yakın</small></div>`;
    if (K.sat.length) h += `<div class="card tight">${K.sat.map((s) => `<div class="row"><div style="display:flex;gap:12px;align-items:center"><span class="chip sat">SAT</span><div><div class="code">${s.code}</div><div class="small muted">${s.neden}</div></div></div><span class="sub">${num(s.p, 2)}</span></div>`).join('')}</div>`;
    if (K.al.length) {
      const pay = K.sermaye ? `her biri ≈ ${num(K.sermaye * 0.10)} TL` : 'her birine sermayenin %10\'u';
      h += `<div class="card tight"><div class="row" style="border:0"><div style="display:flex;gap:10px;align-items:center"><span class="chip al">AL</span><span class="code">${K.al.length} hisse</span></div><span class="small muted">${pay}</span></div>
        ${K.al.map((x) => `<div class="row"><div style="display:flex;gap:10px;align-items:center"><span class="small muted" style="width:18px">${x.rank}</span><span class="code" style="width:64px">${x.code}</span><span class="sub">${x.lot !== null ? '≈ ' + num(x.lot) + ' lot' : ''}</span></div><span class="sub">${num(x.price, 2)} TL</span></div>`).join('')}</div>`;
    }
    if (K.tut.length) h += `<div class="pills" style="align-items:center"><span class="small muted">Tut:</span>${K.tut.map((k) => `<span class="pill" style="font-weight:700;color:var(--txt)">${k}</span>`).join('')}</div>`;
    if (K.altinDegisim) h += `<div class="banner gold">${ICON.gold}<div><div style="font-weight:800;color:var(--goldt)">Boştaki para: ${payYazi(K.altinDegisim.eski)} → ${payYazi(K.altinDegisim.yeni)}</div><div class="small sub" style="margin-top:2px">Altın BYF: ZGOLD veya GLDTR · PPF: ZP8</div></div></div>`;
    if (K.al.length) h += `<div class="banner warn">${ICON.warn}<span>Almadan önce aracı kurum ekranında kontrol et: brüt takas, tek fiyat ya da Yakın İzleme Pazarı varsa o hisseyi atla, yedeğe geç.</span></div>`;
  } else if (K.elde.length) {
    h += `<h2>ELİMDEKİLER</h2><div class="card tight">${K.elde.filter((k) => D.stocks[k]).map((k) => { const s = D.stocks[k]; return `<div class="row"><div><span class="code">${k}</span> <span class="small muted">${num(s.p, 2)} TL · <span class="${s.d >= 0 ? 'up' : 'dn'}">${pct(s.d)}</span></span></div><span class="chip al">TUT</span></div>`; }).join('')}</div>`;
  }
  if (K.yok.length) h += `<div class="banner warn">${ICON.warn}<span>${K.yok.join(', ')} için veri bulunamadı. Kodu kontrol et.</span></div>`;

  const gun = Math.round((parseIso(D.nextMonthEnd) - parseIso(iso(trSimdi()))) / 86400000);
  const aralik = parseIso(D.nextMonthEnd).getMonth() === 11;
  h += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;border-color:rgba(216,179,90,.28)">
    <div><div class="lbl">SIRADAKİ ÖNEMLİ GÜN</div><div style="font-weight:800;font-size:15px;margin-top:4px">${kisaTarih(D.nextMonthEnd)} · ay sonu${aralik ? ' + yıllık kontrol' : ''}</div>
    <div class="small sub" style="margin-top:4px">${aralik ? 'ZP8\'in 1 yıllık getirisini Altın sekmesine gir.' : 'Kapanıştan sonra yeni ayın listesi çıkar.'}</div></div>
    <div style="text-align:center;min-width:56px"><div style="font-family:var(--cond);font-size:44px;font-weight:800;line-height:1;color:var(--gold)">${Math.max(gun, 0)}</div><div class="small muted">gün</div></div></div>`;
  return h;
}

function ekranPortfoy() {
  const elde = store.get('holdings', []);
  const sermaye = store.get('capital', null);
  let h = head('PORTFÖYÜM', `${trTarih(D.dataDate)} kapanışı`);
  h += `<div class="card"><div class="lbl">ELİMDEKİ HİSSELER</div>
    <div style="display:flex;gap:8px;margin-top:10px"><input class="in" id="kodIn" placeholder="Hisse kodu, ör. ASELS" autocapitalize="characters" maxlength="6" style="text-transform:uppercase"><button class="btn sm" data-act="ekle" style="min-width:84px">EKLE</button></div>
    <div id="kodMsg" class="small dn" style="margin-top:6px"></div></div>`;
  if (elde.length) {
    h += `<div class="card tight">${elde.map((k) => {
      const s = D.stocks[k];
      const durum = !s ? '<span class="chip tut">VERİ YOK</span>' : s.x ? '<span class="chip sat">YARIN SAT</span>' : '<span class="chip al">TUT</span>';
      const fark = s && s.e21 ? ((s.e9 / s.e21 - 1) * 100) : null;
      return `<div class="row"><div><div class="code">${k}</div><div class="small muted">${s ? num(s.p, 2) + ' TL · bugün <span class="' + (s.d >= 0 ? 'up' : 'dn') + '">' + pct(s.d) + '</span>' : ''}</div>
        <div class="small muted">${fark !== null ? 'EMA9, EMA21\'in ' + pct(Math.abs(fark)).replace(/^[+−]/, '') + (fark >= 0 ? ' üstünde' : ' altında') : ''}</div></div>
        <div style="display:flex;gap:8px;align-items:center">${durum}<button class="x" data-act="sil" data-kod="${k}" aria-label="${k} sil">×</button></div></div>`;
    }).join('')}</div>`;
  } else {
    h += `<div class="note">Henüz hisse eklemedin. Aldığın hisseleri buraya eklersen, çıkış sinyali geldiğinde Bugün ekranında görürsün.</div>`;
  }
  h += `<div class="card"><label class="f">Sistemdeki toplam para (TL)<input class="in" id="capIn" inputmode="numeric" placeholder="ör. 400000" value="${sermaye ? sermaye : ''}"></label>
    <div class="note" style="margin-top:8px">Ay sonunda her hisse için alınacak lot sayısı bununla hesaplanır (her hisseye %10).</div></div>`;
  h += `<div class="note">Adet, maliyet, kâr/zarar ve aylık getiri grafiği bir sonraki aşamada gelecek.</div>`;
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
  const elde = store.get('holdings', []);
  const L = D.isMonthEnd ? D.list : D.lastMonthEndList;
  const ok = D.isMonthEnd ? D.market.ok : L.marketOk;
  let h = head('AY SONU LİSTESİ', `${trTarih(L.date)} · ${L.scanned} hisse tarandı · ${L.eligible} uygun`);
  h += `<div class="pills">${['Hacimde ilk 150', 'SMA200 üstünde', 'EMA9 > EMA21', 'Tavan/taban ≤ 1', 'XU100 > SMA200 ' + (ok ? '✓' : '✕')].map((t) => `<span class="pill">${t}</span>`).join('')}</div>`;
  if (!ok) h += `<div class="banner red">${ICON.warn}<span>Piyasa şartı yok: bu listeden alım yapılmaz. Liste sadece bilgi için.</span></div>`;
  else if (D.isMonthEnd) h += `<div class="banner red">${ICON.cal}<span>Bu ayın listesi. Yeni hisseleri ertesi işlem günü al.</span></div>`;
  h += L.top.length ? `<div class="card tight"><div class="row" style="border:0;padding:10px 0 4px"><span class="lbl" style="color:var(--gold)">HİSSE · 12-1 MOMENTUM</span><span class="lbl" style="color:var(--gold)">FİYAT</span></div>${listeSatirlari(L, elde)}</div>`
                    : `<div class="card note">Şartları geçen hisse yok.</div>`;
  if (L.reserve.length) h += `<h2>YEDEKLER</h2><div class="card tight">${L.reserve.map((x) => `<div class="row"><span class="small muted" style="width:18px;text-align:right">${x.rank}</span><span class="code" style="flex:1">${x.code}</span><span class="small" style="color:var(--gold)">${pct(x.mom)}</span><span class="sub small" style="width:60px;text-align:right">${num(x.price, 2)}</span></div>`).join('')}</div>`;
  if (!D.isMonthEnd) {
    h += `<details class="card"><summary style="cursor:pointer;font-family:var(--cond);font-weight:800;letter-spacing:1px">BUGÜNKÜ SIRALAMA (BİLGİ)</summary>
      <div class="note" style="margin:8px 0">${trTarih(D.list.date)} kapanışına göre. İşlem sadece ayın son işlem günü yapılır.</div>
      ${D.list.top.length ? listeSatirlari(D.list, elde) : '<div class="note">Şartları geçen hisse yok.</div>'}</details>`;
  }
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
  const G = D.gold, kural = store.get('goldRule', 'SMA200'), ppf = store.get('ppf12', null);
  const ay = AYLAR[parseIso(D.dataDate).getMonth()];
  const simdiki = altinPayi(G.lastMonthEnd);
  const yeni = D.isMonthEnd ? altinPayi(G.today) : null;
  let h = head('ALTIN &amp; PPF', `Boştaki para nerede duracak · ${trTarih(D.dataDate)}`);
  h += `<div class="hero gold"><div class="lbl">${ay.toLocaleUpperCase('tr-TR')} KARARI</div>
    <div class="big" style="color:var(--goldt)">${payYazi(simdiki.pay).toLocaleUpperCase('tr-TR')}</div>
    <div class="small sub" style="margin-top:4px">${kisaTarih(G.lastMonthEnd.date)} kapanışına göre verildi, ay boyunca geçerli.</div>
    <div class="grid3" style="margin-top:12px;font-size:12px;color:#B9A57A">
      <div>Gram altın<div style="font-size:17px;font-weight:800;color:#fff;margin-top:2px">${num(G.today.gram)}</div></div>
      <div>SMA200<div style="font-size:17px;font-weight:800;color:#fff;margin-top:2px">${num(G.today.sma200)}</div></div>
      <div>Fark<div style="font-size:17px;font-weight:800;color:var(--goldt);margin-top:2px">${pct(G.today.diffPct)}</div></div></div></div>`;
  if (yeni) h += `<div class="banner gold">${ICON.gold}<div><div style="font-weight:800;color:var(--goldt)">Yeni ay kararı: ${payYazi(yeni.pay)}</div><div class="small sub">Bugünkü kapanışa göre; ertesi işlem günü uygula.</div></div></div>`;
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
    <label class="f">ZP8'in son 1 yıllık getirisi (%)<input class="in" id="ppfIn" inputmode="decimal" placeholder="ör. 46,9" value="${ppf !== null ? String(ppf).replace('.', ',') : ''}"></label>
    <div class="small sub">Gram altın 12 ay: <b>${pct(G.today.ret12m)}</b>${fark !== null ? ` · stopaj sonrası fark: <b class="${fark < -15 ? 'dn' : ''}">${fark >= 0 ? '+' : '−'}${num(Math.abs(fark), 1)} puan</b>` : ''}</div>
    ${fark !== null ? `<div class="note" style="color:var(--sub)">${fark < -15 ? 'Altın 15 puandan fazla geride: gelecek yıl <b>İki koşul</b> kuralı.' : 'Fark eşiğin içinde: gelecek yıl <b>SMA200</b> kuralı devam.'} (Asıl karar Aralık'ın son işlem günü verilir.)</div>` : '<div class="note">Altın, stopaj sonrası PPF\'nin 15 puandan fazla gerisindeyse gelecek yıl "İki koşul" kuralına geçilir.</div>'}</div>`;
  h += `<div class="card tight"><div class="row"><span class="sub small">ALTINS1 kullanılabilir sınır</span><b>${num(G.altins1Limit, 2)} TL altı</b></div>
    <div class="row"><span class="sub small">Altın BYF / PPF</span><b>ZGOLD veya GLDTR / ZP8</b></div></div>`;
  return h;
}

/* ---------- yönlendirme ve olaylar ---------- */
const EKRAN = { bugun: ekranBugun, portfoy: ekranPortfoy, liste: ekranListe, altin: ekranAltin };
function ciz() {
  const tab = (location.hash || '#bugun').slice(1);
  const f = EKRAN[tab] || ekranBugun;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (EKRAN[tab] ? tab : 'bugun')));
  if (!D) { $app.innerHTML = head('BUGÜN', '') + '<div class="banner red">Veri yüklenemedi. İnternet bağlantını kontrol et.</div>'; return; }
  $app.innerHTML = f();
}
window.addEventListener('hashchange', () => { ciz(); window.scrollTo(0, 0); });

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'ekle') {
    const inp = document.getElementById('kodIn');
    const k = (inp.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const msg = document.getElementById('kodMsg');
    if (!k) return;
    if (!D.stocks[k]) { msg.textContent = `${k} bulunamadı. Kodu kontrol et.`; return; }
    const elde = store.get('holdings', []);
    if (!elde.includes(k)) { elde.push(k); store.set('holdings', elde); }
    ciz();
  } else if (act === 'sil') {
    store.set('holdings', store.get('holdings', []).filter((x) => x !== b.dataset.kod)); ciz();
  } else if (act === 'kural') {
    store.set('goldRule', b.dataset.v); ciz();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'capIn') {
    const v = Number(String(e.target.value).replace(/\./g, '').replace(',', '.'));
    store.set('capital', v > 0 ? v : null);
  } else if (e.target.id === 'ppfIn') {
    const s = String(e.target.value).trim();
    const v = Number(s.replace(',', '.'));
    store.set('ppf12', s && !isNaN(v) ? v : null); ciz();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'kodIn') document.querySelector('[data-act="ekle"]').click();
});

(async function basla() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await veriYukle();
  ciz();
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') { await veriYukle(); ciz(); }
  });
})();
