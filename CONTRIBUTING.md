# Katkı rehberi

RepoLens'e katkı yapmak istediğin için teşekkürler. Bu belge, bir değişikliğin hızla birleştirilmesi için gerekenleri anlatır.

## Başlamadan önce

- Büyük bir değişiklik düşünüyorsan önce bir [öneri](https://github.com/eyupcalskanozturk-tr/repolens/issues/new/choose) aç; yaklaşım üzerinde anlaşmak ikimizin de zamanını korur.
- Küçük düzeltmeler (yazım, seçici güncellemesi, hata düzeltmesi) için doğrudan pull request açabilirsin.

## Kurulum

Gereken: Node.js 24 ve Chrome ya da Chromium.

```powershell
git clone https://github.com/eyupcalskanozturk-tr/repolens.git
cd repolens
npm ci
```

Eklentiyi Chrome'a yükle: `chrome://extensions` → **Geliştirici modu** → **Paketlenmemiş öğe yükle** → depo klasörü. Kodu değiştirince kartın ↻ düğmesine bas ve GitHub sekmesini yenile.

## Kurallar

- **Derleme adımı yok.** Eklenti klasik betiklerle (modül değil) yazılır; `src/` olduğu gibi Chrome'a yüklenir. Yeni bir çalışma zamanı bağımlılığı ekleme.
- **Saf mantık `src/shared/core.js` içinde.** DOM ve `chrome` API'si kullanmayan her yardımcı oraya gider ve `tests/unit/` altında testi yazılır.
- **GitHub API'si yalnızca service worker'dan çağrılır.** Yeni bir uç nokta eklerken `core.js` içindeki izin listesine (`API_ALLOW`) de ekle.
- **Her kullanıcı metni iki dilde.** `_locales/tr` ve `_locales/en` dosyalarına aynı anahtarı ekle; `npm run check` eksik anahtarı yakalar.
- **Yeni izin isteme.** `manifest.json` içindeki izinleri genişletmek kullanıcıya yeni bir uyarı gösterir; gerekiyorsa pull request'te nedenini açıkla.

## Göndermeden önce

```powershell
npm run verify     # manifest, ESLint, Prettier, tür denetimi, birim testleri ve kapsam
npm run test:e2e   # canlı GitHub'da uçtan uca test (arayüze dokunduysan)
```

Kod biçimi Prettier ile otomatik düzeltilir: `npm run format`.

Kullanıcının göreceği bir değişiklikse `CHANGELOG.md` dosyasının en üstüne bir satır ekle. Commit mesajlarında ne değiştiğini ve neden değiştiğini yaz.

## Bir özellik bozulduysa

GitHub arayüzünü sık değiştirir. Çoğu hata, `src/content/features/` altındaki bir seçicinin eskimesinden kaynaklanır: F12 ile hedef elemanı incele, seçiciyi güncelle ve `npm run test:e2e` ile doğrula.
