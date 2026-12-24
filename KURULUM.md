# İvme kurulum notları

Uygulama bu adımlar olmadan da çalışır. Aşağıdaki kurulum üç şeyi açar:

- **Akşam bildirimi:** satış emri çıktığında ve sen "Yaptım" diyene kadar her iş günü akşamı.
- **Kriz bildirimi:** yeni bir kriz alarmı ya da kırmızı kod çıktığında, her ikaz için bir kez.
- **Otomatik yedek:** portföyün kendi Google hesabına bağlı olarak buluta kaydolur.

Yaklaşık 10-15 dakika sürer. Bilgisayardan yapmak daha kolaydır.

## Firebase (isteğe bağlı)

### Önce güvenlik

- `firebase-config.js` içindeki değerler gizli değildir, depoda durabilir.
- 6. adımda inen **`.json` dosyası gizlidir.** Depoya yükleme, sohbete yapıştırma, kimseye gönderme. Tek yeri GitHub'daki **Secrets** bölümüdür.
- E-posta adresini de depodaki dosyaya yazma. Kurala sadece Firebase ekranında yaz.

### 1. Proje aç

1. <https://console.firebase.google.com> adresine kendi Google hesabınla gir.
2. **Create a project** → ad: `ivme` → Google Analytics'i kapat → **Create project**.

### 2. Google ile girişi aç

1. Sol menü: **Authentication** → **Get started**.
2. **Sign-in method** → **Google** → **Enable** → destek e-postanı seç → **Save**.
3. **Settings** → **Authorized domains** → **Add domain** → `emre997.github.io`

### 3. Veritabanını aç

1. Sol menü: **Firestore Database** → **Create database**.
2. Konum: Avrupa'dan bir tane (örneğin `eur3`). Sonradan değişmez.
3. **Start in production mode** → **Create**.
4. **Rules** sekmesi: içindekini sil, depodaki `firestore.rules` dosyasının tamamını yapıştır.
5. `SENIN_ADRESIN@gmail.com` yerine kendi Gmail adresini yaz → **Publish**.

### 4. Web uygulamasını ekle

1. **Project settings** (çark simgesi) → **General** → **Your apps** → web simgesi `</>`.
2. Ad: `ivme` → **Register app**. "Firebase Hosting" kutusunu işaretleme.
3. Ekranda çıkan `firebaseConfig = { ... }` bölümünü kopyala.
4. GitHub'da `firebase-config.js` dosyasını aç → kalem simgesi. `window.FIREBASE_CONFIG = null;` satırını şöyle değiştir:

```js
window.FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```

### 5. Bildirim anahtarı

1. **Project settings** → **Cloud Messaging** → **Web configuration** → **Web Push certificates** → **Generate key pair**.
2. Çıkan uzun **Key pair** metnini kopyala.
3. Aynı dosyada son satırı `window.FIREBASE_VAPID = 'KOPYALADIĞIN METİN';` yap → **Commit changes**.

### 6. Motorun anahtarı (gizli)

1. **Project settings** → **Service accounts** → **Generate new private key** → **Generate key**. Bir `.json` dosyası iner.
2. GitHub'da depo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
3. Name: `FIREBASE_SA`. Secret: `.json` dosyasının içindeki metnin tamamı → **Add secret**.
4. İkinci bir secret ekle. Name: `BILDIRIM_EPOSTA`. Secret: Gmail adresin. Böylece bildirim sadece sana gider.
5. Bilgisayardaki `.json` dosyasını sil, çöp kutusunu da boşalt.

### 7. Telefonda aç

1. İvme'yi kapatıp yeniden aç. **Ayarlar** → Google ile giriş yap.
2. "Telefon bildirimleri" satırında **Aç** → izin ver.
3. Denemek için GitHub → **Actions** → **Motor** → **Run workflow**. Bekleyen emir yoksa bildirim gelmemesi normaldir.

### Olmazsa

| Gördüğün | Sebep |
| --- | --- |
| Giriş penceresi açılıp kapanıyor, "unauthorized domain" | 2. adımda alan adı eklenmemiş |
| "Missing or insufficient permissions" | 3. adımda kurallardaki e-posta, giriş yaptığın adresle aynı değil |
| Bildirim izni çıkmıyor | Telefonda Chrome → site ayarları → bildirimler engelli |
| Motor'da "FIREBASE_SA tanımlı değil" | 6. adımdaki secret'ın adı farklı yazılmış |

Uygulama hiçbir durumda emir göndermez, aracı kurum şifresi istemez.
