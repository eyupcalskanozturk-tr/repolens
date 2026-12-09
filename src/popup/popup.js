/**
 * RepoLens popup + ayarlar sayfası (aynı arayüz; ?view=options geniş düzen).
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
  const locale = chrome.i18n.getUILanguage();

  const DEFAULTS = { badges: true, tree: true, vscode: true, gold: true };
  const FEATURES = [
    { key: 'badges', num: 1 },
    { key: 'tree', num: 2 },
    { key: 'vscode', num: 3 },
    { key: 'gold', num: 4 },
  ];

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
      ...FEATURES.map(({ key, num }) => {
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
        const badge = Object.assign(document.createElement('span'), { className: 'feature__num', textContent: num });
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
