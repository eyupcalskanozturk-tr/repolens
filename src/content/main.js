/**
 * Orkestratör: rota değişimini izler, ayarları uygular, özellikleri çalıştırır.
 *
 * GitHub bir SPA gibi davranır (Turbo + React Router): sayfa yenilenmeden URL değişir.
 * Bu yüzden üç kaynaktan sinyal toplanır:
 *   1) turbo:load / turbo:render / popstate / pageshow olayları
 *   2) DOM değişimleri (MutationObserver) → URL değiştiyse yeniden çalıştır,
 *      değişmediyse eklenen elemanlar silinmiş mi diye kontrol et (React yeniden render edebilir)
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
  const repoCache = new Map(); // "owner/repo" → Promise<{ok,data}>

  function repoInfo(owner, repo, force = false) {
    const key = `${owner}/${repo}`.toLowerCase();
    if (force || !repoCache.has(key)) {
      const p = RL.api(`repos/${owner}/${repo}`, { force });
      repoCache.set(key, p);
      // Hatalı yanıtları kalıcı tutma: bir sonraki gezinmede tekrar denensin.
      p.then((r) => !r.ok && setTimeout(() => repoCache.get(key) === p && repoCache.delete(key), 30000));
    }
    return repoCache.get(key);
  }

  async function run({ force = false } = {}) {
    if (!document.body) return;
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

    for (const f of RL.features) {
      try {
        await f.apply(ctx);
      } catch (err) {
        console.warn(`[RepoLens] ${f.id}:`, err);
      }
      if (ctx.signal.aborted) return;
    }
  }

  // ---- Gezinme sinyalleri ------------------------------------------------------

  const scheduleRun = RL.debounce(() => run(), 60);
  // URL aynı ama React bölümü yeniden çizdiyse eksik elemanları geri ekle.
  const scheduleHeal = RL.debounce(() => run(), 400);

  function onMutation() {
    if (location.href !== lastUrl) scheduleRun();
    else scheduleHeal();
  }

  ['turbo:load', 'turbo:render', 'pageshow'].forEach((ev) => document.addEventListener(ev, scheduleRun));
  window.addEventListener('popstate', scheduleRun);
  document.addEventListener('repolens:refresh', () => run({ force: true }));

  let observer = null;
  function observe() {
    observer?.disconnect();
    observer = new MutationObserver((records) => {
      // Kendi elemanlarımızdaki değişiklikleri yok say (sonsuz döngüyü önler).
      for (const r of records) {
        const t = r.target;
        if (t.nodeType === 1 && t.closest?.('.rl-tree, .rl-vscode, .rl-badges')) continue;
        onMutation();
        return;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ---- Ayarlar ve mesajlar -------------------------------------------------------

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings) {
      settings = { ...RL.DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      run();
    }
    if (area === 'local' && changes.token) {
      repoCache.clear();
      run({ force: true });
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'toggleTree') RL.features.find((f) => f.id === 'tree')?.toggle?.();
  });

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

  start();
})();
