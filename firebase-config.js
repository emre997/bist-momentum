/* Firebase ayarları. Boş kaldığı sürece uygulama sadece telefonda çalışır (bulut yedeği ve bildirim olmaz).
   Kurulum: KURULUM.md → "Firebase (isteğe bağlı)".
   Bu değerler gizli değildir; Firebase web uygulamaları için herkese açık olması normaldir.
   Güvenliği firestore.rules dosyası sağlar. */
window.FIREBASE_CONFIG = null;
/* Örnek:
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "bist-momentum-xxxx.firebaseapp.com",
  projectId: "bist-momentum-xxxx",
  storageBucket: "bist-momentum-xxxx.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
*/
window.FIREBASE_VAPID = ''; // Cloud Messaging → Web Push certificates → Key pair
