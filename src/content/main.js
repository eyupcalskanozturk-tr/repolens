/**
 * Orkestratör: rota değişimini izler, ayarları uygular, özellikleri çalıştırır.
 *
 * GitHub bir SPA gibi davranır (Turbo + React Router): sayfa yenilenmeden URL değişir.
 * Sinyaller:
 *   1) turbo:load / turbo:render / popstate / pageshow olayları
 *   2) DOM değişimleri (MutationObserver):
 *      - URL değiştiyse → tam çalıştırma (önceki çalıştırma iptal edilir)
 *      - URL aynıysa   → "onarım": React bir bölümü yeniden çizip eklediğimiz elemanı
 *                         sildiyse geri ekle. Devam eden çalıştırmayı asla iptal etmez.
 *
 * Özellikler birbirini beklemez (paralel çalışır): rozetlerin "About" bölümünü
 * beklemesi butonun veya ağacın gecikmesine yol açmaz.
 */
(() => {
  'use strict';
  const RL = window.RepoLens;
  const { parseRoute } = window.RepoLensCore;

  // Aynı sekmeye iki kez enjekte edilirse ikinciyi durdur.
  if (RL.started) return;
  RL.started = true;

  let settings = { ...RL.DEFAULT_SETTINGS };
  let lastUrl = '';
  let controller = null;
  let running = 0;
  let healPending = false; // çalışırken gelen onarım isteği: iş bitince yeniden dene
  let stopped = false;
  const repoCache = new Map(); // "owner/repo" → Promise<{ok,data}>

  function repoInfo(owner, repo, force = false) {
    const key = `${owner}/${repo}`.toLowerCase();
    if (force || !repoCache.has(key)) {
      const p = RL.api(`repos/${owner}/${repo}`, { force });
      repoCache.set(key, p);
      // Hatalı yanıtları kalıcı tutma: bir sonraki gezinmede tekrar denensin.
      p.then((r) => {
        if (!r.ok) setTimeout(() => repoCache.get(key) === p && repoCache.delete(key), 30000);
        if (r.error?.code === 'extension_reloaded') shutdown();
      });
    }
    return repoCache.get(key);
  }

  async function run({ force = false } = {}) {
    if (stopped || !document.body) return;
    if (!RL.alive()) return shutdown();

    lastUrl = location.href;
    controller?.abort();
    controller = new AbortController();

    const route = parseRoute(location.pathname);
    const ctx = {
      route,
      settings,
      signal: controller.signal,
      repo: route.kind === 'repo' ? repoInfo(route.owner, route.repo, force) : null,
    };

    running++;
    try {
      await Promise.all(
        RL.features.map(async (f) => {
          try {
            await f.apply(ctx);
          } catch (err) {
            console.warn(`[RepoLens] ${f.id}:`, err);
          }
        }),
      );
    } finally {
      running--;
      // GitHub bir özellik çalışırken eklediğimiz bir elemanı sildiyse (ör. React "About"u yeniden
      // çizdi) o anki onarım atlanmıştı; sayfa sonra sessiz kalırsa bir daha tetiklenmez.
      if (!running && healPending) {
        healPending = false;
        scheduleHeal();
      }
    }
  }

  /** Eklenti güncellendi/kaldırıldı: eski sekmedeki betik sessizce kendini kapatır. */
  function shutdown() {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    controller?.abort();
    for (const f of RL.features) {
      try {
        f.teardown();
      } catch {
        /* yok say */
      }
    }
  }

  // ---- Gezinme sinyalleri ------------------------------------------------------

  const scheduleRun = RL.debounce(() => run(), 60);
  const scheduleHeal = RL.debounce(() => {
    if (location.href !== lastUrl || !running) run();
    else healPending = true;
  }, 400);

  ['turbo:load', 'turbo:render', 'pageshow'].forEach((ev) => document.addEventListener(ev, scheduleRun));
  window.addEventListener('popstate', scheduleRun);
  document.addEventListener('repolens:refresh', () => run({ force: true }));

  const OWN = '.rl-tree, .rl-vscode, .rl-badges';
  let observer = null;
  function observe() {
    if (stopped) return;
    observer?.disconnect();
    observer = new MutationObserver((records) => {
      if (location.href !== lastUrl) return scheduleRun();
      // Yalnızca bizim eklediğimiz elemanlar → yok say (sonsuz döngüyü önler).
      // Bizim elemanımız silindiyse → onarım gerekir.
      const foreign = records.some((r) => {
        const t = r.target;
        if (t instanceof Element && t.closest(OWN)) return false;
        const onlyOursAdded =
          r.removedNodes.length === 0 && [...r.addedNodes].every((n) => n instanceof Element && n.matches(OWN));
        return !onlyOursAdded;
      });
      if (foreign) scheduleHeal();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ---- Ayarlar ve mesajlar -------------------------------------------------------

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.settings) {
        settings = { ...RL.DEFAULT_SETTINGS, .../** @type {object} */ (changes.settings.newValue || {}) };
        run();
      }
      if (area === 'local' && changes.token) {
        repoCache.clear();
        run({ force: true });
      }
    });

    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (sender.id !== chrome.runtime.id) return;
      if (msg?.type === 'toggleTree') RL.features.find((f) => f.id === 'tree')?.toggle?.();
      // Popup "Bu sayfa" kartı için: hangi repodayız? (popup'a ek izin gerektirmeden)
      if (msg?.type === 'whereAmI') reply({ route: parseRoute(location.pathname) });
    });
  } catch {
    stopped = true;
  }

  // ---- Başlat ------------------------------------------------------------------

  async function start() {
    settings = await RL.loadSettings();
    // Altın tema ayarını DOM hazır olmadan uygula (titreme olmasın).
    RL.features.find((f) => f.id === 'gold')?.apply({ settings });

    if (!document.body) {
      await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    }
    observe();
    // Turbo <body>'yi değiştirirse gözlemciyi yeni body'ye taşı.
    document.addEventListener('turbo:load', observe);
    run();
  }

  if (!stopped) start();
})();
