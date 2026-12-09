/**
 * RepoLens popup + ayarlar sayfası (aynı arayüz; ?view=options geniş düzen).
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
  const locale = chrome.i18n.getUILanguage();

  const DEFAULTS = { badges: true, tree: true, vscode: true, gold: true };
  // Octicons (MIT) yolları
  const ICONS = {
    badges: 'M1.5 1.75V13.5h13.75a.75.75 0 0 1 0 1.5H.75a.75.75 0 0 1-.75-.75V1.75a.75.75 0 0 1 1.5 0Zm14.28 2.53-5.25 5.25a.75.75 0 0 1-1.06 0L7 7.06 4.28 9.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.25-3.25a.75.75 0 0 1 1.06 0L10 7.94l4.72-4.72a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Z',
    tree: 'M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z',
    vscode: 'M9.504.43a1.516 1.516 0 0 1 2.437 1.713L10.415 5.5h2.123c1.57 0 2.346 1.909 1.22 3.004l-7.34 7.142a1.249 1.249 0 0 1-.871.354h-.302a1.25 1.25 0 0 1-1.157-1.723L5.633 10.5H3.462c-1.57 0-2.346-1.909-1.22-3.004L9.503.429Z',
    gold: 'M1 2.75C1 1.784 1.784 1 2.75 1h2.5C6.216 1 7 1.784 7 2.75v2.5A1.75 1.75 0 0 1 5.25 7h-2.5A1.75 1.75 0 0 1 1 5.25Zm8 0C9 1.784 9.784 1 10.75 1h2.5c.966 0 1.75.784 1.75 1.75v2.5A1.75 1.75 0 0 1 13.25 7h-2.5A1.75 1.75 0 0 1 9 5.25Zm-8 8C1 9.784 1.784 9 2.75 9h2.5C6.216 9 7 9.784 7 10.75v2.5A1.75 1.75 0 0 1 5.25 15h-2.5A1.75 1.75 0 0 1 1 13.25Zm8 0C9 9.784 9.784 9 10.75 9h2.5c.966 0 1.75.784 1.75 1.75v2.5A1.75 1.75 0 0 1 13.25 15h-2.5A1.75 1.75 0 0 1 9 13.25Z',
  };
  const FEATURES = ['badges', 'tree', 'vscode', 'gold'].map((key) => ({ key }));

  function svgIcon(d) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'currentColor');
    svg.append(path);
    return svg;
  }

  if (new URLSearchParams(location.search).get('view') === 'options') {
    document.documentElement.classList.add('is-options');
  }
  document.documentElement.lang = locale;

  // ---- i18n ------------------------------------------------------------------

  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  $('token').placeholder = t('tokenPlaceholder');
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;

  const send = (msg) =>
    chrome.runtime.sendMessage(msg).catch(() => ({ ok: false, error: { code: 'internal' } }));

  // ---- Özellik anahtarları ---------------------------------------------------------

  async function renderFeatures() {
    const { settings = {} } = await chrome.storage.sync.get('settings');
    const current = { ...DEFAULTS, ...settings };
    const list = $('features');
    list.replaceChildren(
      ...FEATURES.map(({ key }) => {
        const id = `feat-${key}`;
        const input = Object.assign(document.createElement('input'), {
          type: 'checkbox',
          id,
          checked: !!current[key],
          role: 'switch',
        });
        input.addEventListener('change', async () => {
          const { settings: s = {} } = await chrome.storage.sync.get('settings');
          await chrome.storage.sync.set({ settings: { ...DEFAULTS, ...s, [key]: input.checked } });
        });

        const li = document.createElement('li');
        li.className = 'feature';
        const label = document.createElement('label');
        label.htmlFor = id;
        const badge = Object.assign(document.createElement('span'), { className: `feature__icon feature__icon--${key}` });
        badge.append(svgIcon(ICONS[key]));
        const text = document.createElement('span');
        text.className = 'feature__text';
        text.append(
          Object.assign(document.createElement('strong'), { textContent: t(`feat_${key}`) }),
          Object.assign(document.createElement('small'), { textContent: t(`feat_${key}_desc`) }),
        );
        const sw = Object.assign(document.createElement('span'), { className: 'switch' });
        sw.append(input, Object.assign(document.createElement('span'), { className: 'switch__track', ariaHidden: 'true' }));
        label.append(badge, text, sw);
        li.append(label);
        return li;
      }),
    );
  }

  // ---- API limiti ----------------------------------------------------------------

  async function renderRate() {
    const res = await send({ type: 'rateLimit' });
    const meter = $('meter');
    const chip = $('auth-chip');
    if (!res?.ok) {
      $('rate-text').textContent = res?.error?.code === 'bad_token' ? t('errBadToken') : t('errOffline');
      $('rate-reset').textContent = '';
      $('meter-fill').style.width = '0%';
      chip.textContent = '';
      return;
    }
    const { limit, remaining, reset, authed } = res.data;
    const pct = limit ? Math.round((remaining / limit) * 100) : 0;
    meter.setAttribute('aria-valuemax', String(limit));
    meter.setAttribute('aria-valuenow', String(remaining));
    $('meter-fill').style.width = `${pct}%`;
    meter.classList.toggle('is-low', pct < 15);
    $('rate-text').textContent = t('rateRemaining', [remaining.toLocaleString(locale), limit.toLocaleString(locale)]);
    const mins = Math.max(0, Math.ceil((reset - Date.now()) / 60000));
    $('rate-reset').textContent = t('rateReset', [String(mins)]);
    chip.textContent = authed ? t('rateAuthed') : t('rateAnon');
    chip.classList.toggle('chip--ok', !!authed);
  }

  // ---- Token -------------------------------------------------------------------

  function setStatus(text, kind = '') {
    const el = $('token-status');
    el.textContent = text;
    el.className = `status ${kind ? `status--${kind}` : ''}`;
  }

  async function renderToken() {
    const { token } = await chrome.storage.local.get('token');
    $('remove-token').hidden = !token;
    $('token').value = '';
    $('token').placeholder = token ? '••••••••••••' + token.slice(-4) : t('tokenPlaceholder');
  }

  $('token-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = $('token').value.trim();
    if (!value) return;
    setStatus(t('tokenChecking'));
    const res = await send({ type: 'testToken', token: value });
    if (!res?.ok) {
      setStatus(res?.error?.code === 'offline' ? t('errOffline') : t('tokenInvalid'), 'error');
      return;
    }
    await chrome.storage.local.set({ token: value });
    await send({ type: 'clearCache' });
    setStatus(t('tokenSaved', [res.data.login]), 'ok');
    await renderToken();
    await renderRate();
  });

  $('remove-token').addEventListener('click', async () => {
    await chrome.storage.local.remove('token');
    await send({ type: 'clearCache' });
    setStatus(t('tokenRemoved'));
    await renderToken();
    await renderRate();
  });

  $('clear-cache').addEventListener('click', async () => {
    await send({ type: 'clearCache' });
    setStatus(t('cacheCleared'), 'ok');
  });

  // ---- Kısayol -----------------------------------------------------------------

  chrome.commands.getAll((cmds) => {
    const cmd = cmds.find((c) => c.name === 'toggle-tree');
    $('shortcut').textContent = cmd?.shortcut || t('shortcutNone');
  });
  $('change-shortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

  renderFeatures();
  renderToken();
  renderRate();
})();
