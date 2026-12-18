# Güvenlik politikası

## Desteklenen sürümler

Güvenlik düzeltmeleri yalnızca en son sürüme ([Releases](https://github.com/eyupcalskanozturk-tr/repolens/releases/latest)) yapılır.

## Açık bildirme

Bir güvenlik açığı bulduysan lütfen **herkese açık bir issue açma**. Bunun yerine GitHub'ın özel bildirim formunu kullan:

**[Güvenlik açığı bildir](https://github.com/eyupcalskanozturk-tr/repolens/security/advisories/new)**

Bildirimde şunlar olsun:

- Açığın ne olduğu ve hangi dosyayı ya da özelliği etkilediği
- Yeniden üretme adımları
- Olası etkisi (ör. token'ın sızması, bir sayfaya kod enjekte edilmesi)

Bildirimi olabildiğince hızlı yanıtlarım. Düzeltme yayınlandıktan sonra, istersen adınla birlikte teşekkür notu eklenir.

## Kapsam

Özellikle şu konulardaki bildirimler değerli:

- Kişisel erişim token'ının sayfaya, başka bir eklentiye ya da `api.github.com` dışına sızması
- GitHub sayfasındaki içerik üzerinden eklentinin arayüzüne kod enjekte edilmesi
- Service worker'ın izin listesi dışındaki adreslere istek atmasına yol açan girdiler

Eklentinin topladığı ve saklamadığı veriler için: [PRIVACY.md](PRIVACY.md)
