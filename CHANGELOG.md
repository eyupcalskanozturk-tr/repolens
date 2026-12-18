# Değişiklik Günlüğü

## Yayımlanmamış

### Proje
- Kod kontrolü (ESLint), kod biçimi (Prettier) ve JSDoc tür denetimi; CI her push'ta hepsini çalıştırır
- Birim testleri için kapsam eşiği (satır %95, dal %80)
- Uçtan uca test her pazartesi canlı GitHub'da GitHub Actions üzerinde çalışır
- Katkı rehberi, güvenlik politikası, hata ve öneri şablonları, Dependabot

## 1.3.0 — 2026-12-18

### Yeni
- Yeni ikon: pirinç bir kamera diyaframı (mercek açıklığı); 16 px'de de okunur
- Popup'ta "Bu sayfa" kartı: açık sekmedeki reponun yıldız, fork, açık issue sayısı, son push zamanı; tek tıkla vscode.dev'de aç (açık dosyayla birlikte) ve klon adresini kopyala. Ek izin istemez: popup, sekmedeki RepoLens betiğine sorar
- Ağaçta satır menüsü (⋯ düğmesi ya da Shift+F10): yolu kopyala, commit'e sabit kalıcı bağlantıyı kopyala, ham dosyayı aç, üste sabitle
- Sabitlenen dosyalar: repo başına saklanır, panelin üstünde listelenir
- Klasör ipucunda toplam dosya sayısı ve boyut (ör. `.github · 6 dosya, 2,2 KB`)

### Düzeltmeler
- Rozetler bazen hiç görünmüyordu: GitHub "About" bölümünü yeniden çizip rozetleri sildiğinde, o sırada başka bir özellik (ör. ağaç) çalışıyorsa onarım atlanıyor ve bir daha denenmiyordu. Artık iş bitince onarım yeniden deneniyor

### Tasarım
- Popup sadeleşti: özellik ikonlarının kutuları kalktı, token formu katlanır oldu, pirinç rengi yalnızca birincil düğmede ve açık anahtarlarda
- Türkçede büyük sayılar "15 B" yerine "15 bin" (bayt sanılmasın)

## 1.2.0 — 2026-12-09

### Yeni
- Ağaçta yolu kopyala: satırın üzerine gelince beliren düğme ya da odaktaki satırda Ctrl+C
- Dosya satırlarının ipucunda boyut (ör. `package.json · 4,5 KB`)
- Açık klasörler sayfa yenilenince hatırlanıyor (sekme oturumu boyunca, repo ve dal başına)
- Başlıkta "Ağacı yenile" düğmesi: önbelleği atlayıp GitHub'a yeniden sorar
- GitHub Actions: her push'ta kontrol, birim testleri ve paket; `v*` etiketinde mağaza paketiyle GitHub sürümü

### Düzeltmeler
- Repoya push gelince ağaç kendiliğinden tazeleniyor. Önceden boş bir repoya ilk push'tan sonra 5 dakika boyunca "Bu repo henüz boş" görünebiliyordu
- `package.json` ile manifest sürümü farklıysa `npm run check` hata veriyor

## 1.1.0 — 2026-12-09

### Stabilite
- Özellikler artık paralel çalışıyor: "About" bölümü geç geldiğinde VS Code butonu ve ağaç 6 saniyeye kadar gecikiyordu
- URL değişmeden tetiklenen onarım turları devam eden yüklemeyi iptal etmiyor
- Eklenti güncellenince eski sekmeler eklediklerini temizleyip sessizce duruyor
- Service worker önbellek yazımları sıraya alındı (LRU dizini yarış durumu)
- `feature/x` gibi eğik çizgili dallar GitHub'ın gömülü `refInfo` verisiyle doğru çözülüyor
- Aktif dosyaya kaydırma artık sayfayı kaydırmıyor, yalnızca paneli
- Dar pencerelerde (<1012 px) panel kapalı başlıyor
- Repo değiştiğinde eski ağaç yanıtı yeni repoyu ezmiyor

### Tasarım
- Rozetler: kesik çerçeveli haplar yerine değer + etiketten oluşan sade istatistik ızgarası
- Ağaç: girinti çizgileri, dosya türüne göre renkli ikonlar, sahip avatarı, dal ve dosya sayısı başlıkta
- Arama: eşleşen harfler vurgulanıyor
- Popup: sistem temasını izliyor (açık/koyu), numaralar yerine özellik ikonları, Chrome'un eklenti sayfası yazı tipi küçültmesi düzeltildi
- Koyu temada altın tonları ayrı ayarlandı

## 1.0.0 — 2026-12-04

İlk sürüm.

- ① Repo istatistik rozetleri: boyut, son push, açık issue+PR, yıldız, fork, lisans
- ② VS Code tarzı dosya ağacı: arama, klavye ile gezinme, açık dosya vurgusu, yeniden boyutlandırma, büyük repolar için tembel yükleme
- ③ VS Code'da aç: vscode.dev, github.dev, masaüstü VS Code'da klonlama
- ④ Altın katkı grafiği: açık ve koyu temaya göre ayrı palet
- Eklenti menüsü: özellik anahtarları, API limit göstergesi, token doğrulama, önbellek temizleme
- ETag tabanlı önbellek, izinli API yolu listesi, Türkçe ve İngilizce arayüz
