/**
 * ④ Altın katkı grafiği — renkler tamamen CSS'te (content.css).
 * JS yalnızca ayar kapatıldığında <html>'e "rl-gold-off" sınıfı ekler.
 * Varsayılan açık olduğu için sayfa yüklenirken yeşil→altın titremesi olmaz.
 */
(() => {
  'use strict';
  const RL = window.RepoLens;

  RL.features.push({
    id: 'gold',
    always: true, // rota fark etmez; profil, organizasyon ve hovercard'larda da çalışır
    apply({ settings }) {
      document.documentElement.classList.toggle('rl-gold-off', !settings.gold);
    },
    teardown() {},
  });
})();
