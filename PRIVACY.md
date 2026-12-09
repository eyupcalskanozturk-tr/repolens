# RepoLens — Gizlilik Politikası / Privacy Policy

_Son güncelleme / Last updated: 2026-12-04_

## Türkçe

- RepoLens **hiçbir kişisel veri toplamaz**, analiz/izleme kodu içermez ve kendi sunucusu yoktur.
- Eklenti yalnızca `https://api.github.com` adresine istek atar; açtığın GitHub sayfasındaki repo bilgisi ve dosya listesi için.
- İsteğe bağlı kişisel erişim token'ın yalnızca bu cihazda, `chrome.storage.local` içinde saklanır. Yalnızca GitHub API'sine `Authorization` başlığıyla gönderilir; GitHub sayfasına, üçüncü taraflara veya geliştiriciye asla gönderilmez.
- API yanıtları, istek sayısını azaltmak için cihazında önbelleğe alınır. Ayarlardaki **Önbelleği temizle** ile silebilir, eklentiyi kaldırarak tamamen yok edebilirsin.
- Özellik tercihlerin (açık/kapalı) Chrome hesabınla senkronize edilebilir (`chrome.storage.sync`); bunlar yalnızca dört açık/kapalı değeridir.

## English

- RepoLens **collects no personal data**, contains no analytics or tracking, and has no server of its own.
- The extension only sends requests to `https://api.github.com`, to read repository details and the file list for the GitHub page you are viewing.
- Your optional personal access token is stored only on this device in `chrome.storage.local`. It is sent only to the GitHub API in the `Authorization` header — never to the GitHub page, third parties, or the developer.
- API responses are cached on your device to reduce requests. Use **Clear cache** in settings, or uninstall the extension, to delete them.
- Your feature toggles may sync through your Chrome account (`chrome.storage.sync`); they are four on/off values only.

## İzinler / Permissions

| İzin | Neden |
| --- | --- |
| `storage`, `unlimitedStorage` | Ayarlar, token ve API önbelleği (büyük repoların dosya ağaçları birkaç MB olabilir) |
| `https://api.github.com/*` | Repo bilgisi ve dosya ağacını okumak |
| İçerik betiği `https://github.com/*` | Rozetleri, ağacı, butonu ve altın temayı sayfaya eklemek |
