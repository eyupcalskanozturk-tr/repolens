# Değişiklik Günlüğü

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
