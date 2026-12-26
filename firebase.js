/* Bulut yedeği (Firestore) ve telefon bildirimleri (FCM).
   firebase-config.js içindeki FIREBASE_CONFIG boşsa hiçbir şey yapmaz; uygulama telefonda yerel çalışmaya devam eder.
   Eşitleme: bu cihazda son gerçek değişiklik zamanı (localTs) ile bulutta en son görülen zaman (syncTs) karşılaştırılır. */
const CFG = window.FIREBASE_CONFIG;
const VAPID = window.FIREBASE_VAPID;
const SURUM = '10.12.2';

if (CFG && CFG.apiKey) {
  const [{ initializeApp }, A, F, M] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${SURUM}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${SURUM}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${SURUM}/firebase-firestore.js`),
    import(`https://www.gstatic.com/firebasejs/${SURUM}/firebase-messaging.js`).catch(() => null)
  ]);
  const app = initializeApp(CFG);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let kul = null, zamanlayici = null, durum = '', yaziliyor = false;
  const YEREL = ['pf', 'kom', 'ppfAd', 'altinAd', 'ppfElle', 'tavsiye', 'altinStopaj', 'gunlukGoster', 'tedbirElle', 'bakim', 'arsDefter', 'arsNot', 'arsKarar', 'arsTutar'];
  const sayi = (k) => Number(localStorage.getItem('bm.' + k) || 0);
  const ham = (k) => localStorage.getItem('bm.' + k);
  const saat = (ms) => new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const yerelBos = () => {
    try { const p = JSON.parse(ham('pf') || 'null'); return !p || (!(p.holdings || []).length && !(p.trades || []).length && !(p.flows || []).length); }
    catch (e) { return true; }
  };
  const belge = () => F.doc(db, 'kullanicilar', kul.uid);

  async function eslestir() {
    const snap = await F.getDoc(belge());
    const d = snap.exists() ? snap.data() : null;
    const bulut = d ? (d.guncel || 0) : 0, gordugum = sayi('syncTs'), benim = sayi('localTs');
    if (d && d.veri && (yerelBos() || (bulut > gordugum && !(benim > gordugum && benim > bulut)))) {
      for (const k of YEREL) { const v = d.veri[k]; if (v !== undefined && v !== null) localStorage.setItem('bm.' + k, v); }
      localStorage.setItem('bm.syncTs', String(bulut)); localStorage.setItem('bm.localTs', String(bulut));
      durum = 'buluttan alındı · ' + saat(bulut);
      if (window.BM_CIZ) window.BM_CIZ();
    } else if (benim > bulut || !d) await gonder();
    else durum = 'güncel · ' + saat(bulut);
  }
  async function gonder() {
    if (!kul || yaziliyor) return;
    yaziliyor = true;
    try {
      const veri = {}; for (const k of YEREL) veri[k] = ham(k);
      const ts = sayi('localTs') || Date.now();
      await F.setDoc(belge(), { veri, guncel: ts, email: kul.email || null }, { merge: true });
      localStorage.setItem('bm.syncTs', String(ts));
      durum = 'yedeklendi · ' + saat(ts);
    } catch (e) { durum = 'yedekleme hatası: ' + (e.code || e.message); }
    yaziliyor = false;
  }
  let bildirim = 'kapalı';
  async function bildirimAc() {
    if (!kul) return 'Önce Google ile giriş yap.';
    if (!M || !(await M.isSupported())) return 'Bu tarayıcı bildirimleri desteklemiyor. Uygulamayı Chrome ile ana ekrana ekleyip oradan aç.';
    if (!VAPID) return 'Bildirim anahtarı (VAPID) firebase-config.js dosyasına eklenmemiş.';
    const izin = await Notification.requestPermission();
    if (izin !== 'granted') { bildirim = 'izin verilmedi'; return 'Bildirim izni verilmedi. Telefon ayarlarından bu uygulamaya bildirim izni ver.'; }
    const reg = await navigator.serviceWorker.ready;
    const token = await M.getToken(M.getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
    if (!token) return 'Bildirim anahtarı alınamadı.';
    await F.setDoc(belge(), { tokens: F.arrayUnion(token) }, { merge: true });
    localStorage.setItem('bm.fcm', token); bildirim = 'açık';
    return 'Bildirimler açıldı. Her akşam kısa bir özet, işlem günlerinde uyarı gelecek.';
  }

  window.BMCloud = {
    hazir: () => true,
    kullanici: () => kul,
    sonSenkron: () => durum || '–',
    bildirimDurumu: () => (typeof Notification !== 'undefined' && Notification.permission === 'granted' && ham('fcm')) ? 'açık' : bildirim,
    async giris() {
      const p = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(auth, p); } catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await A.signInWithRedirect(auth, p);
        else throw e;
      }
    },
    async cikis() { await A.signOut(auth); durum = ''; },
    bildirimAc,
    degisti(k) {
      if (!YEREL.includes(k)) return;
      localStorage.setItem('bm.localTs', String(Date.now()));
      if (!kul) return;
      clearTimeout(zamanlayici); zamanlayici = setTimeout(gonder, 2500);
    },
    async baslat() {}
  };
  A.getRedirectResult(auth).catch(() => {});
  A.onAuthStateChanged(auth, async (u) => {
    kul = u;
    if (u) { try { await eslestir(); } catch (e) { durum = 'okuma hatası: ' + (e.code || e.message); } }
    if (window.BM_CIZ) window.BM_CIZ();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && kul) eslestir().catch(() => {});
    if (document.visibilityState === 'hidden' && kul && sayi('localTs') > sayi('syncTs')) gonder();
  });
  if (window.BM_CIZ) window.BM_CIZ();
}
