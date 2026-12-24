/* Haftanın zinciri: bu hafta hangi hareket hangisini tetikledi (hafta.json, motor her hafta yazar; hafta.py).
   Yalnız öğretir; hiçbir alım satım kararına girmez. */
'use strict';

const HZ_AD = { faiz: 'ABD faizi', dxy: 'Dolar endeksi', ons: 'Ons altın', usd: 'Dolar/TL', gram: 'Gram altın', xu: 'BIST100', spx: 'ABD borsası', petrol: 'Petrol' };
const hzAd2 = (k) => (['xu', 'usd', 'spx', 'faiz'].includes(k) ? HZ_AD[k] : HZ_AD[k].charAt(0).toLocaleLowerCase('tr-TR') + HZ_AD[k].slice(1)); // cümle içinde
const HZ_L = { // neden, sonuç, neden beklenir, neden kopar
  fd: ['faiz', 'dxy', 'ABD tahvilinin faizi doların çekiciliğini belirler: faiz artınca para dolara yönelir, inince uzaklaşır.', 'Avrupa’da ya da Japonya’da faiz daha hızlı değişirse dolar ABD faizini izlemez.'],
  do: ['dxy', 'ons', 'Ons altın dolarla fiyatlanır: dolar güçlenince altın diğer ülkelere pahalı gelir, zayıflayınca ucuzlar.', 'Savaş, kriz korkusu ya da merkez bankalarının alımı varken dolar ile altın aynı yöne gidebilir.'],
  og: ['ons', 'gram', 'Gram altın, ons ile dolar/TL’nin çarpımıdır.', 'Dolar/TL aynı hafta ters yönde daha çok oynarsa gramı o belirler. Bir yıllık bakışta, dolar/TL %20 artarken gramın düşmesi için onsun en az %16 düşmesi gerekir.'],
  dt: ['dxy', 'usd', 'Dolar dünyada hangi yöne giderse dolar/TL de çoğu kez o yöne itilir.', 'Dolar/TL’yi kısa vadede dünyadan çok Merkez Bankası’nın politikası belirler. 2023 ortasından beri kur her hafta azar azar arttığı için dünyadaki doları neredeyse hiç izlemiyor.'],
  ug: ['usd', 'gram', 'Gram altın, ons ile dolar/TL’nin çarpımıdır.', 'Ons aynı hafta ters yönde daha çok oynarsa gramı o belirler.'],
  ub: ['usd', 'xu', 'Hızlı kur artışı enflasyon ve faiz korkusu getirir, hisse satılır.', 'Artış küçük ya da beklenen bir artışsa borsa aldırmayabilir; 2023 ortasından beri çoğunlukla böyle.'],
  sb: ['spx', 'xu', 'Büyük yatırımcılar riski bütün dünyada birlikte artırır ya da azaltır.', 'Türkiye’ye özgü haberler (faiz, siyaset, enflasyon) dünyanın önüne geçebilir.'],
  pf: ['petrol', 'faiz', 'Petrol pahalanınca enflasyon beklentisi, onunla birlikte faiz de yükselir; ucuzlayınca tersi.', 'Petrol talep zayıfladığı ya da arz değiştiği için oynarsa faiz başka yöne gidebilir.']
};
const HZ_TERS = { do: 1, ub: 1 }; // beklenen yön nedenin tersi
let HZ = null;
function hzUygula(h) {
  const iyi = h && typeof h.hafta === 'string' && h.ne && Array.isArray(h.H) && Array.isArray(h.gec) && h.H.every((x) => HZ_L[x.id] && x.n > 0 && typeof x.a === 'number' && typeof x.b === 'number') && Object.keys(HZ_AD).every((k) => Array.isArray(h.ne[k]));
  if (!iyi || (HZ && (h.hafta < HZ.hafta || (h.hafta === HZ.hafta && JSON.stringify(h) === JSON.stringify(HZ))))) return false; HZ = h; return true;
}
hzUygula(store.get('hafta', null));
fetch('hafta.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((h) => { if (h && hzUygula(h)) { store.set('hafta', h, true); if (window.BM_CIZ && !document.querySelector('#bk')) (typeof ogCizDurarak === 'function' ? ogCizDurarak : window.BM_CIZ)(); } }).catch(() => { /* çevrimdışı: eldeki hafta kalır */ });

const hzDeger = (k, x) => (k === 'faiz' ? `${x >= 0 ? '+' : '−'}${nf(2).format(Math.abs(x))} puan` : pct(Math.abs(x) < 0.05 ? 0 : x));
const hzFiil = (k, x) => (k === 'faiz' ? (x > 0 ? 'arttı' : x < 0 ? 'indi' : 'aynı kaldı') : x > 0 ? 'yükseldi' : x < 0 ? 'düştü' : 'aynı kaldı');
const hzYon = (id, y) => { const [a, b] = HZ_L[id], s = HZ_TERS[id] ? -y : y; return `${HZ_AD[a]} ${a === 'faiz' ? (y > 0 ? 'artınca' : 'inince') : y > 0 ? 'yükselince' : 'düşünce'} ${hzAd2(b)} ${b === 'faiz' ? (s > 0 ? 'artar' : 'iner') : s > 0 ? 'yükselir' : 'düşer'}`; };
const hzAralik = () => { const c = parseIso(HZ.hafta), p = new Date(c.getFullYear(), c.getMonth(), c.getDate() - 4); return p.getMonth() === c.getMonth() ? `${p.getDate()}–${c.getDate()} ${AYLAR[c.getMonth()]}` : `${kisaTarih(iso(p))} – ${kisaTarih(HZ.hafta)}`; };
const hzSoz = () => { const n = HZ.H.length, k = HZ.H.filter((x) => x.ok).length; return !n ? 'Sakin hafta: hiçbir neden alışılmışın dışında oynamadı.' : k === n ? `${n} halka tetiklendi, ${n === 1 ? 'o da' : 'hepsi'} beklendiği gibi çalıştı.` : k === 0 ? `${n} halka tetiklendi, hiçbiri çalışmadı.` : `${n} halka tetiklendi: ${k} tanesi çalıştı, ${n - k} tanesi koptu.`; };
function hzHalkaIc(x) {
  const [a, b, neden, kop] = HZ_L[x.id], o = Math.round(x.k / x.n * 100), f = o - x.baz, G = HZ.gec.flatMap(([, L]) => L).filter(([id]) => id === x.id);
  return `<p><b>Neden beklenir?</b> ${neden}</p><p><b>${x.ok ? 'Ne zaman kopar?' : 'Neden kopmuş olabilir?'}</b> ${kop}</p>${bks('Bu büyüklükte hafta', String(x.n), '', '2003’ten beri')}${bks('Beklenen yönde olan', `${x.k} (%${o})`)}${bks('Sıradan haftada', `%${x.baz}`)}${G.length ? bks('Son 12 haftada', `${G.filter((g) => g[2]).length}/${G.length} çalıştı`) : ''}<p>${f >= 20 ? 'Güçlü bir bağ.' : f >= 10 ? 'Bağ var ama her hafta güvenilmez.' : 'Fark küçük: bu bağ haftalık bakışta zayıf.'}</p>${x.d && typeof dzDonemIc === 'function' ? dzDonemIc(x.d.map(([n, k, b]) => [n, n ? Math.round(k / n * 100) : null, b, 0]), 'hafta') : ''}`;
}
function hzKart() {
  if (!HZ) return ''; const S = HZ.sonra, H = HZ.H.slice().sort((p, q) => (p.ok === q.ok ? (q.k / q.n - q.baz / 100) - (p.k / p.n - p.baz / 100) : p.ok ? 1 : -1)); // kopanlar önce: öğreten onlar
  const satir = (x, i) => { const [a, b] = HZ_L[x.id]; return `<button class="hz-h" ${kt('hz_' + i, hzYon(x.id, x.y), hzHalkaIc(x))}><span><b>${HZ_AD[a]}</b> ${hzFiil(a, x.a)} <em>${hzDeger(a, x.a)}</em></span><i class="hz-ok ${x.ok ? 'v' : 'y'}" aria-hidden="true"></i><span><b>${HZ_AD[b]}</b> ${hzFiil(b, x.b)} <em>${hzDeger(b, x.b)}</em></span><small class="${x.ok ? 'up' : 'am'}">${x.ok ? '✓ çalıştı' : 'koptu'}</small></button>`; };
  const sonra = S ? (() => { const y = (k) => { const q = S[k], o = Math.round(q.k / q.n * 100), f = o - q.baz; return `${hzAd2(k)} ${q.n} kezin ${q.k} tanesinde artıda bitti (%${o}, normalde %${q.baz})${Math.abs(f) < 10 ? '' : f > 0 ? ': normalden sık' : ': normalden seyrek'}`; }, kucuk = ['xu', 'gram'].every((k) => Math.abs(Math.round(S[k].k / S[k].n * 100) - S[k].baz) < 10);
    return `<div class="tk-b">Geçmişte sonra ne geldi?</div><div class="small sub">Haftanın en sıra dışı hareketi: <b>${hzAd2(S.k)} ${hzDeger(S.k, HZ.ne[S.k][0])}</b>, haftaların %${S.sira}’${sonEk(S.sira)}n büyük. Böyle haftalardan sonraki 4 haftada ${y('xu')}; ${y('gram')}.${kucuk ? ' <b>Fark küçük: bu hareket gelecek ayı söylemiyor.</b>' : ''}</div>`; })() : '';
  const hepsi = () => `${Object.keys(HZ_AD).map((k) => bks(HZ_AD[k], hzDeger(k, HZ.ne[k][0]), '', `haftaların %${HZ.ne[k][1]} kadarında bundan düşüktü`)).join('')}<p class="note">Cuma kapanışından cuma kapanışına. En büyük beşte bire giren hareket “tetik” sayılır.</p>`;
  return `<div class="card">${kb('Haftanın zinciri', { sag: hzAralik() })}<p class="og-p">${hzSoz()}</p>${H.length ? `<div class="hz-l">${H.map(satir).join('')}</div>` : ''}${sonra}
    <div class="lnk-d"><button class="lnk" ${kt('hzhepsi', 'Haftanın hareketleri', hepsi)}>Bütün hareketler</button>${nasil('hz', 'Motor her hafta sekiz piyasa hareketine bakar. Neden tarafındaki hareket 2003’ten beri en büyük beşte birdeyse halka tetiklenmiş sayılır. Sonuç aynı hafta beklenen yöne gittiyse çalıştı, gitmediyse koptu.</p><p>Aynı hafta birlikte olmaları birinin ötekine sebep olduğunu kanıtlamaz; bu yüzden geçmişteki sıklık ve sıradan haftadaki oran yanında yazar. Alım satım kararını etkilemez, yatırım tavsiyesi değildir.')}</div>${HZ.gecici ? '<div class="note" style="margin-top:8px">Cuma akşamı ABD piyasası kapanmadan hesaplandı; pazartesi akşamı kesinleşir.</div>' : ''}</div>`;
}
function hzSatir() { // Bugün ekranında tek satır
  if (!HZ || Math.round((parseIso(bugunIso()) - parseIso(HZ.hafta)) / 864e5) > 12) return ''; const n = HZ.H.length, k = HZ.H.filter((x) => x.ok).length;
  return `<a class="kr-git" href="#ogren"><span class="ct">Haftanın zinciri</span><small>${n ? `${k} çalıştı${n - k ? `, ${n - k} koptu` : ''}` : 'sakin hafta'}</small></a>`;
}
