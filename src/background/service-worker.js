/**
 * RepoLens service worker
 * - GitHub API isteklerinin tek kapısı (token sayfaya hiç inmez)
 * - ETag ile koşullu istek: 304 yanıtları rate limit'ten düşmez
 * - chrome.storage.local önbelleği (TTL + LRU budama)
 */
importScripts('/src/shared/core.js');

const { isAllowedApiPath } = self.RepoLensCore;

const API_ROOT = 'https://api.github.com/';
const FRESH_MS = 3 * 60 * 1000; // bu süre içinde ağa hiç çıkma
const MAX_ENTRIES = 80; // önbellekte tutulacak en fazla yanıt
const CACHE_PREFIX = 'cache:';
const INDEX_KEY = 'cacheIndex';

const DEFAULT_SETTINGS = {
  badges: true,
  tree: true,
  vscode: true,
  gold: true,
};

const inflight = new Map();

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const { settings } = /** @type {{ settings?: object }} */ (await chrome.storage.sync.get('settings'));
  await chrome.storage.sync.set({ settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } });
  if (reason === 'update') await clearCache();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-tree') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && tab.url?.startsWith('https://github.com/')) {
    chrome.tabs.sendMessage(tab.id, { type: 'toggleTree' }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Yalnızca kendi eklentimizin sayfalarından/içerik betiklerinden gelen mesajlar.
  if (sender.id !== chrome.runtime.id) return false;

  const handlers = {
    api: () => apiGet(msg.path, { force: !!msg.force, since: Number(msg.since) || 0 }),
    rateLimit: () => getRateLimit(),
    clearCache: () => clearCache().then(() => ({ ok: true })),
    testToken: () => testToken(msg.token),
    openOptions: () => chrome.runtime.openOptionsPage().then(() => ({ ok: true })),
  };
  const handler = handlers[msg?.type];
  if (!handler) return false;

  handler()
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: { code: 'internal', message: String(err?.message || err) } }));
  return true; // asenkron yanıt
});

async function getToken() {
  const { token } = await chrome.storage.local.get('token');
  return typeof token === 'string' && token.trim() ? token.trim() : '';
}

function buildHeaders(token, etag) {
  const h = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) h.Authorization = `Bearer ${token}`;
  if (etag) h['If-None-Match'] = etag;
  return h;
}

async function recordRateLimit(res, authed) {
  const limit = Number(res.headers.get('x-ratelimit-limit'));
  const remaining = Number(res.headers.get('x-ratelimit-remaining'));
  const reset = Number(res.headers.get('x-ratelimit-reset'));
  if (!Number.isFinite(limit) || !Number.isFinite(remaining)) return;
  await chrome.storage.session.set({ rateLimit: { limit, remaining, reset: reset * 1000, authed, at: Date.now() } });
}

/**
 * Önbellekli GET. Dönüş: { ok:true, data, stale? } | { ok:false, error:{code,...} }
 * - force: önbelleği atla, her zaman sunucuya sor (ETag ile)
 * - since: bu zamandan (ms) önce yazılmış önbellek kaydı bayat sayılır.
 *          Ağaç için repo'nun pushed_at değeri verilir: push'tan sonra eski ağaç gösterilmez.
 */
async function apiGet(path, { force = false, since = 0 } = {}) {
  if (!isAllowedApiPath(path)) return { ok: false, error: { code: 'forbidden_path' } };

  const key = CACHE_PREFIX + path;
  if (inflight.has(key)) return inflight.get(key);

  const job = (async () => {
    const cached = /** @type {{ t: number, data: any, etag?: string } | undefined} */ (
      (await chrome.storage.local.get(key))[key]
    );
    const fresh = cached && Date.now() - cached.t < FRESH_MS && !(since && cached.t < since);
    if (!force && fresh) {
      return { ok: true, data: cached.data };
    }

    const token = await getToken();
    let res;
    try {
      res = await fetch(API_ROOT + path, { headers: buildHeaders(token, cached?.etag) });
    } catch {
      if (cached) return { ok: true, data: cached.data, stale: true };
      return { ok: false, error: { code: 'offline' } };
    }
    await recordRateLimit(res, !!token);

    if (res.status === 304 && cached) {
      cached.t = Date.now();
      await putCache(key, cached);
      return { ok: true, data: cached.data };
    }

    if (res.ok) {
      const data = await res.json();
      await putCache(key, { etag: res.headers.get('etag') || '', t: Date.now(), data });
      return { ok: true, data };
    }

    const error = await describeError(res, !!token);
    if (cached && error.code === 'rate_limited') return { ok: true, data: cached.data, stale: true, error };
    return { ok: false, error };
  })();

  inflight.set(key, job);
  try {
    return await job;
  } finally {
    inflight.delete(key);
  }
}

async function describeError(res, authed) {
  const remaining = res.headers.get('x-ratelimit-remaining');
  const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000 || null;
  if ((res.status === 403 || res.status === 429) && (remaining === '0' || res.status === 429)) {
    return { code: 'rate_limited', reset, authed };
  }
  if (res.status === 401) return { code: 'bad_token' };
  if (res.status === 404) return { code: 'not_found', authed };
  if (res.status === 409) return { code: 'empty_repo' };
  return { code: 'http_error', status: res.status };
}

// ---- Önbellek (LRU) --------------------------------------------------------

// Önbellek dizini oku-değiştir-yaz yapar: eşzamanlı yazımlar sırayla çalışmalı,
// aksi halde dizinden kayıt düşer ve o kayıtlar hiç budanmaz.
let cacheLock = Promise.resolve();
function withCacheLock(fn) {
  const next = cacheLock.then(fn, fn);
  cacheLock = next.catch(() => {});
  return next;
}

function putCache(key, entry) {
  return withCacheLock(() => putCacheUnlocked(key, entry));
}

async function putCacheUnlocked(key, entry) {
  const { [INDEX_KEY]: index = [] } = /** @type {Record<string, string[]>} */ (
    await chrome.storage.local.get(INDEX_KEY)
  );
  const next = index.filter((k) => k !== key);
  next.push(key);
  const evicted = next.length > MAX_ENTRIES ? next.splice(0, next.length - MAX_ENTRIES) : [];
  try {
    await chrome.storage.local.set({ [key]: entry, [INDEX_KEY]: next });
  } catch {
    // Kota vb. hatada önbelleği tamamen boşaltıp devam et.
    await clearCacheUnlocked();
    return;
  }
  if (evicted.length) await chrome.storage.local.remove(evicted);
}

function clearCache() {
  return withCacheLock(clearCacheUnlocked);
}

async function clearCacheUnlocked() {
  // Yalnızca anahtar adları gerekir; büyük ağaç yanıtlarını belleğe çekme.
  const keys = chrome.storage.local.getKeys
    ? await chrome.storage.local.getKeys()
    : Object.keys(await chrome.storage.local.get(null));
  await chrome.storage.local.remove([...keys.filter((k) => k.startsWith(CACHE_PREFIX)), INDEX_KEY]);
}

// ---- Popup yardımcıları ----------------------------------------------------

async function getRateLimit() {
  const token = await getToken();
  try {
    const res = await fetch(API_ROOT + 'rate_limit', { headers: buildHeaders(token) });
    if (res.ok) {
      const { resources } = await res.json();
      const core = resources.core;
      const info = {
        limit: core.limit,
        remaining: core.remaining,
        reset: core.reset * 1000,
        authed: !!token,
        at: Date.now(),
      };
      await chrome.storage.session.set({ rateLimit: info });
      return { ok: true, data: info };
    }
    if (res.status === 401) return { ok: false, error: { code: 'bad_token' } };
  } catch {
    /* ağ yoksa son bilinen değeri döndür */
  }
  const { rateLimit } = await chrome.storage.session.get('rateLimit');
  return rateLimit ? { ok: true, data: rateLimit, stale: true } : { ok: false, error: { code: 'offline' } };
}

async function testToken(token) {
  if (typeof token !== 'string' || !token.trim()) return { ok: false, error: { code: 'bad_token' } };
  try {
    const res = await fetch(API_ROOT + 'user', { headers: buildHeaders(token.trim()) });
    if (res.status === 401) return { ok: false, error: { code: 'bad_token' } };
    if (!res.ok) return { ok: false, error: { code: 'http_error', status: res.status } };
    const user = await res.json();
    return { ok: true, data: { login: user.login, limit: Number(res.headers.get('x-ratelimit-limit')) || null } };
  } catch {
    return { ok: false, error: { code: 'offline' } };
  }
}
