/* Parasız deneme (gölge takip): dört kural takımı motorda kâğıt üstünde yürür (golge.py). Yalnız bilgi verir; liste ve planı değiştirmez. */
'use strict';

const GL_KIM = {
  sistem: ['Mevcut sistem', 'Bugün uyguladığın kurallar. Karşılaştırmanın temeli.'],
  eski: ['Eski kural', '26 Aralık 2026’ya kadarki kural: kâr şartı yok, gerisi aynı. Kâr şartının gerçekte ne kattığını bu fark gösterecek.'],
  kat3: ['3 kat önlemi', 'Aynı kurallar, tek farkla: son bir yılda BIST100’e göre 3 kattan fazla değerlenen hisse alınmaz. Amaç, tabanda kilitlenen hisseye yakalanmamak.'],
  hizli: ['En iyi model', '2010-2026 testinde en çok kazandıran kurallar: ayda iki karar, 5 hisse, hızlı çıkış. Görmediği yıllarda mevcut sistemi geçemedi, o yüzden yalnız izleniyor.'],
};
const GL_SURE = 12; // karar için beklenen ay
const GL_DEFTER = '<a class="lnk" href="#fikir/fikirler">Fikir defteri</a>';
const glAy = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

function golgeKart() {
  const S = D.shadow; if (!S || !S.start) return '';
  const tanim = Object.values(GL_KIM).map(([ad, ne]) => `<div class="gl-t"><b>${ad}</b><span>${ne}</span></div>`).join('');
  const nas = nasil('golge', `Dördü de 100 TL ile aynı gün başlar, aynı işlem maliyetini öder, boştaki parayı aynı yerde tutar. Emirler gerçekçidir: karar akşam, işlem ertesi gün; tavanda kapanan hisse alınamaz, tabanda kapanan satılamaz ve emir ertesi güne kalır. Son 3 iş gününden eski sonuçlar sonradan değişmez.
</p><p><b>Testte (2010-2026) yılda reel getiri ve en derin düşüş:</b> mevcut sistem %32,2 ve %21; eski kural %25,7 ve %34; 3 kat önlemi %31,1 ve %22; en iyi model %53,7 ve %23 (22 farklı karar gününün ortalaması). Ama her yıl o güne kadarki en iyi model seçilseydi, sonraki yıllarda getirisi %17,1’de kalıyordu; eski kural %24,8. Deneme bu yüzden var. 3 kat önlemi eski kuralda düşüşü %34’ten %23’e indiriyordu; kâr şartı aynı hisselerin çoğunu elediği için artık fark yaratmıyor. Yatırım tavsiyesi değildir.`, 'Nasıl hesaplanıyor?');
  const giris = '<div class="small sub">Dört kural takımı her akşam kâğıt üstünde yürür. Paran kullanılmaz, alım satım listen değişmez.</div>';
  if (!S.started || !S.kars) return katla('golge', 'Parasız deneme', S.error ? 'bu akşam hesaplanamadı' : `${kisaTarih(S.start)} akşamı başlıyor`, `${giris}${S.error ? '<div class="note" style="margin-top:8px">Hesap bu akşam yapılamadı; motor bir sonraki çalışmada yeniden dener. Listeni ve planını etkilemez.</div>' : ''}<div style="margin-top:6px">${tanim}</div><div class="lnk-d">${nas}${GL_DEFTER}</div>`);
  const r = (x) => (x === null || x === undefined ? '' : x > 0.004 ? 'up' : x < -0.004 ? 'dn' : ''), y = (x) => (x === null || x === undefined ? '–' : pct(Math.abs(x) < 0.05 ? 0 : x));
  const ay = glAy(S.start, D.dataDate), son = (k) => (k.months.length ? k.months[k.months.length - 1].r : null), ref = S.ref || {};
  const satir = (ad, a, b, c, cls = '') => `<div class="gl-s ${cls}"><span>${ad}</span><span class="${r(a)}">${y(a)}</span><span class="${r(b)}">${b === '' ? '' : y(b)}</span><span class="${c === '' ? '' : r(c)}">${c === '' ? '' : y(c)}</span></div>`;
  const tablo = `<div class="gl-s h"><span></span><span>Toplam</span><span>Bu ay</span><span>En derin düşüş</span></div>${S.kars.map((k) => satir((GL_KIM[k.id] || [k.ad])[0], k.value - 100, son(k), k.dd)).join('')}${satir('PPF', ref.ppf, '', '', 'gl-r')}${satir('BIST100', ref.xu, '', '', 'gl-r')}`;
  const elde = S.kars.map((k) => `<div class="gl-t"><b>${(GL_KIM[k.id] || [k.ad])[0]}</b><span>${k.holdings.length ? k.holdings.map(esc).join(', ') : `Hisse yok, para ${k.idle === 'ALTIN' ? 'altın fonunda' : 'PPF’de'}.`}${k.stuck ? ` Tabanda kilitli hisse yüzünden ${k.stuck} kez satamadı.` : ''}</span></div>`).join('');
  const t = S.kars[0].value, L = S.kars.slice(1).map((k) => [(GL_KIM[k.id] || [k.ad])[0], k.value / t * 100 - 100]);
  const fark = ay < 1 ? 'Yeni başladı; ilk fark hisse alımı başlayınca görünür.' : L.every((x) => Math.abs(x[1]) < 0.05) ? 'Şimdilik aralarında fark yok. Borsa zayıfken hepsinde para bekler.' : L.map(([ad, f]) => (Math.abs(f) < 0.05 ? `${ad} sistemle aynı.` : `${ad} sistemin %${nf(1).format(Math.abs(f))} ${f > 0 ? 'önünde' : 'gerisinde'}.`)).join(' ');
  const hukum = ay < GL_SURE ? `<b>Karar için erken: ${ay < 1 ? 'ilk ay' : `${ay}. ay`}, en az ${GL_SURE} ay beklenecek.</b> Birkaç iyi ya da kötü ay bir şey kanıtlamaz.` : `<b>${ay} ay doldu, sonuç konuşulabilir.</b> Yine de tek bir dönem; kural değişikliği için testle birlikte değerlendir.`;
  return katla('golge', 'Parasız deneme', ay < 1 ? 'yeni başladı' : `${ay}. ay`, `${giris}<div style="margin-top:10px">${tablo}</div><div class="ky-kutu" style="margin-top:12px">${fark}<br>${hukum}</div>
    <div class="lnk-d">${nasil('golgeElde', elde, 'Şu an ne tutuyorlar?')}${nasil('golgeKim', tanim, 'Farkları ne?')}${nas}${GL_DEFTER}</div>`);
}
