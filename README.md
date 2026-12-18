<p align="center">
  <img src="icons/icon128.png" width="96" alt="RepoLens" />
</p>

<h1 align="center">RepoLens</h1>

<p align="center">
  <a href="https://github.com/eyupcalskanozturk-tr/repolens/releases/latest"><img src="https://img.shields.io/github/v/release/eyupcalskanozturk-tr/repolens?label=s%C3%BCr%C3%BCm" alt="Son sürüm" /></a>
  <a href="https://github.com/eyupcalskanozturk-tr/repolens/actions/workflows/ci.yml"><img src="https://github.com/eyupcalskanozturk-tr/repolens/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/eyupcalskanozturk-tr/repolens/actions/workflows/e2e.yml"><img src="https://github.com/eyupcalskanozturk-tr/repolens/actions/workflows/e2e.yml/badge.svg" alt="Uçtan uca test" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/eyupcalskanozturk-tr/repolens?label=lisans" alt="Lisans: MIT" /></a>
</p>

<p align="center">
  GitHub'a 4 yeni özellik ekleyen Chrome eklentisi.<br />
  <sub>Manifest V3 · Vanilla JS · build aracı yok · sıfır çalışma zamanı bağımlılığı</sub>
</p>

![Repo ana sayfası: solda dosya ağacı, sağda rozetler ve VS Code butonu](docs/screenshots/repo-home.png)

## Özellikler

| # | Özellik | Nerede |
| --- | --- | --- |
| ① | **Repo istatistikleri**: son push, boyut, açık issue+PR, yıldız, fork, lisans. Kutucuklar ilgili sayfaya gider. | Repo ana sayfası → "About" bölümü |
| ② | **VS Code tarzı dosya ağacı**: girinti çizgileri, dosya türüne göre renkli ikonlar, eşleşmeleri vurgulayan arama, açık dosya vurgusu, satır menüsü (yolu ya da commit'e sabit kalıcı bağlantıyı kopyala, ham dosyayı aç, üste sabitle), sabitlenen dosyalar, dosya ve klasör boyutu ipuçları, sayfa yenilense de açık kalan klasörler, klavyeyle gezinme, yeniden boyutlandırma. | Tüm repo sayfaları → solda sabit panel |
| ③ | **VS Code'da aç**: tek tıkla vscode.dev; menüden github.dev veya masaüstü VS Code'da klonlama. Açık dosya/klasör/PR korunur. | Tüm repo sayfaları → sağ alt köşe |
| ④ | **Altın katkı grafiği**: yeşil kareler altın olur. Açık temada soluk→koyu altın, koyu temada bronz→neon. | Profil sayfaları |

Eklenti menüsü açık sekmedeki reponun özetini gösterir: yıldız, fork, açık issue, son push; tek tıkla vscode.dev'de açma ve klon adresini kopyalama. Her özellik buradan ayrı ayrı açılıp kapatılabilir; değişiklik sayfayı yenilemeden uygulanır.

<p>
  <img src="docs/screenshots/pins.png" width="49%" alt="Sabitlenen dosyalar ve satır menüsü" />
  <img src="docs/screenshots/search.png" width="49%" alt="Dosya arama" />
</p>
<p>
  <img src="docs/screenshots/dark-blob.png" width="100%" alt="Koyu tema: dosya sayfası" />
</p>
<p>
  <img src="docs/screenshots/gold-graph.png" width="64%" alt="Altın katkı grafiği" />
  <img src="docs/screenshots/popup.png" width="30%" alt="Eklenti menüsü" />
</p>

## Kurulum (30 saniye)

1. Bu klasörü indir ya da klonla.
2. Chrome'da `chrome://extensions` adresini aç.
3. Sağ üstten **Geliştirici modu**'nu aç.
4. **Paketlenmemiş öğe yükle** → `repolens/` klasörünü seç.
5. Herhangi bir GitHub reposunu aç.

Edge, Brave, Opera, Arc gibi Chromium tabanlı tarayıcılarda da aynı adımlarla çalışır (Chrome 116+).

## Kullanım

| Eylem | Nasıl |
| --- | --- |
| Ağacı aç/kapat | <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> ya da paneldeki gizle düğmesi (kısayol `chrome://extensions/shortcuts` üzerinden değiştirilebilir) |
| Dosya ara | Paneldeki arama kutusu; <kbd>↓</kbd> sonuçlara geçer, <kbd>Enter</kbd> ilk sonucu açar, <kbd>Esc</kbd> temizler |
| Ağaçta gezin | <kbd>↑</kbd> <kbd>↓</kbd> satırlar, <kbd>→</kbd> klasörü aç, <kbd>←</kbd> kapat / üst klasöre çık, <kbd>Home</kbd> <kbd>End</kbd> |
| Panel genişliği | Panelin sağ kenarını sürükle (220–640 px, hatırlanır); çift tık varsayılana döndürür |

RepoLens paneli açıkken GitHub'ın kendi dosya ağacı gizlenir; panel kapatılınca geri gelir. 1012 px'ten dar pencerelerde panel kapalı başlar ve açılınca içeriğin üzerine biner.

## GitHub API limiti ve token

Token olmadan GitHub API **saatte 60 istek** verir. RepoLens repo başına 2 istek atar ve yanıtları 5 dakika önbellekte tutar. Süresi dolan yanıtlar ETag ile doğrulanır; `304 Not Modified` yanıtları limitten düşmez. Normal kullanımda bu yeterlidir.

Daha fazlası ya da **özel repolar** için eklenti menüsünden bir token ekle:

1. [Fine-grained token oluştur](https://github.com/settings/personal-access-tokens/new)
2. Repository access: ihtiyacına göre *Public repositories* ya da seçili repolar
3. İzinler: **Metadata: Read-only** + **Contents: Read-only** (başka izin gerekmez)
4. Token'ı RepoLens menüsüne yapıştır → **Kaydet**. Token doğrulanır ve limit saatte 5.000 olur.

Token yalnızca bu cihazda saklanır ve sadece service worker'dan api.github.com'a gönderilir; GitHub sayfasına hiç inmez. Ayrıntılar için [PRIVACY.md](PRIVACY.md) dosyasına bak.

## Mimari

```
repolens/
├─ manifest.json              MV3 kimlik kartı, izinler, kısayol
├─ _locales/{tr,en}/          Türkçe + İngilizce arayüz metinleri
├─ icons/                     16 · 32 · 48 · 128 px (scripts/make-icons.py üretir)
├─ src/
│  ├─ shared/core.js          Saf mantık: rota çözümleme, ağaç kurma, arama, biçimlendirme (Node'da test edilir)
│  ├─ background/
│  │  └─ service-worker.js    Tek API kapısı: izinli yol listesi, ETag, LRU önbellek, rate limit, token
│  ├─ content/
│  │  ├─ util.js              Güvenli DOM oluşturucu (innerHTML yok), Octicon ikonları, i18n, waitFor
│  │  ├─ main.js              SPA gezinme takibi (Turbo olayları + MutationObserver), özellik orkestrasyonu
│  │  ├─ content.css          Tüm stiller; GitHub'ın Primer değişkenleriyle açık/koyu tema uyumlu
│  │  └─ features/            badges.js · tree.js · vscode.js · contrib.js
│  └─ popup/                  Eklenti menüsü + ayarlar sayfası
├─ tests/
│  ├─ unit/                   node:test, core.js için
│  └─ e2e/smoke.mjs           Playwright: eklentiyi gerçek Chromium'a yükleyip canlı github.com'da 24 kontrol (açık + koyu tema, dar ekran, SPA geçişleri)
└─ scripts/                   check · build-zip · make-icons
```

**Tasarım kararları**

- **Token sayfaya inmez.** İçerik betikleri `chrome.runtime.sendMessage` ile service worker'a sorar. Service worker yalnızca izin verilen API yollarına (`repos/{o}/{r}`, `git/trees/...`) istek atar.
- **XSS yok.** Dosya adları dahil API'den gelen hiçbir veri `innerHTML` ile basılmaz; her şey `textContent` ile eklenir.
- **GitHub'ın değişen class adlarına dayanıklı.** GitHub'ın yeni React arayüzündeki class adları hash'lidir (ör. `sidebarSection__oqw6Y8`). Rozetler "About" başlığından yola çıkılarak yerleştirilir ve eski arayüz için yedek seçici vardır. React bir bölümü yeniden çizip eklenen elemanları silerse orkestratör bunu fark edip yeniden ekler.
- **Dev repolar.** `git/trees?recursive=1` yanıtı `truncated` gelirse ağaç tembel moda geçer: klasörler açıldıkça yüklenir. Klasör içerikleri her durumda ilk açılışta çizilir, böylece 100 bin dosyalı repolarda da sayfa donmaz.
- **Turbo geçişleri.** Panel ve buton `<html>`'in doğrudan çocuğudur. Turbo `<body>`'yi değiştirdiğinde ağacın açık klasörleri ve kaydırma konumu korunur.
- **Özellikler birbirini beklemez.** Her özellik paralel çalışır; "About" bölümü geç gelse bile ağaç ve buton hemen görünür. URL değişmeden tetiklenen onarım turları devam eden yüklemeyi iptal etmez.
- **Eğik çizgili dallar.** `feature/x` gibi dal adları, GitHub'ın sayfaya gömdüğü `refInfo` verisiyle doğru ayrıştırılır.
- **Eklenti güncellemesi.** Eski sekmelerdeki betik bağlantısını kaybettiğini fark edip eklediği her şeyi temizler ve durur.
- **Önbellek tutarlılığı.** Service worker'daki önbellek dizini yazımları sıraya alınır; eşzamanlı istekler LRU dizinini bozmaz.

## Geliştirme

```powershell
npm ci                 # geliştirme araçları: ESLint, Prettier, TypeScript, Playwright
npm run verify         # aşağıdakilerin hepsi; CI de bunu çalıştırır
npm run check          #   manifest dosyaları, dil anahtarları, sözdizimi
npm run lint           #   ESLint
npm run format:check   #   Prettier (düzeltmek için: npm run format)
npm run typecheck      #   JSDoc tür denetimi (derleme yok, kod yine sade JS)
npm run test:coverage  #   birim testleri ve kapsam eşiği (satır %95)
npm run test:e2e       # canlı GitHub'da uçtan uca test (HEADED=1 pencereyi gösterir, GITHUB_TOKEN sınırı artırır)
npm run build          # verify + dist/repolens-<sürüm>.zip (mağaza paketi)
```

Kodu değiştirdikten sonra `chrome://extensions` sayfasında RepoLens kartındaki ↻ düğmesine basıp GitHub sekmesini yenile. Katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md), güvenlik açıkları için [SECURITY.md](SECURITY.md).

**Sürüm çıkarmak:** `manifest.json` ve `package.json` sürümünü artır, CHANGELOG'a `## x.y.z — tarih` başlığı ekle, commit'le, sonra:

```powershell
git tag v1.2.0
git push origin v1.2.0
```

GitHub Actions paketi üretip CHANGELOG notlarıyla bir GitHub sürümüne ekler. Her push'ta `npm run verify` çalışır; uçtan uca test her pazartesi canlı GitHub'da kendiliğinden çalışır, Actions sekmesinden elle de başlatılabilir. Dependabot geliştirme araçlarının güncellemelerini haftalık pull request olarak önerir.

**Bir özellik çalışmazsa:** GitHub arayüzü değişmiş olabilir. F12 ile hedef elemanı inceleyip `src/content/features/` altındaki ilgili seçiciyi güncelle, ardından `npm run test:e2e` çalıştır.

## Lisans

[MIT](LICENSE) © 2026 Eyup Caliskanozturk. İkonlar [GitHub Octicons](https://github.com/primer/octicons) (MIT).
