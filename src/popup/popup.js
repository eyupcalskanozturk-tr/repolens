/**
 * RepoLens popup + ayarlar sayfası (aynı arayüz; ?view=options geniş düzen).
 */
(() => {
  'use strict';

  /**
   * Popup'taki öğeler farklı türlerde (input, a, img…); burada tek tek daraltmak yerine any.
   * @param {string} id
   * @returns {any}
   */
  const $ = (id) => document.getElementById(id);
  const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key;
  const locale = chrome.i18n.getUILanguage();

  const DEFAULTS = { badges: true, tree: true, vscode: true, gold: true };
  // Octicons (MIT) yolları
  const ICONS = {
    badges:
      'M1.5 1.75V13.5h13.75a.75.75 0 0 1 0 1.5H.75a.75.75 0 0 1-.75-.75V1.75a.75.75 0 0 1 1.5 0Zm14.28 2.53-5.25 5.25a.75.75 0 0 1-1.06 0L7 7.06 4.28 9.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.25-3.25a.75.75 0 0 1 1.06 0L10 7.94l4.72-4.72a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Z',
    tree: 'M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z',
    vscode:
      'M9.504.43a1.516 1.516 0 0 1 2.437 1.713L10.415 5.5h2.123c1.57 0 2.346 1.909 1.22 3.004l-7.34 7.142a1.249 1.249 0 0 1-.871.354h-.302a1.25 1.25 0 0 1-1.157-1.723L5.633 10.5H3.462c-1.57 0-2.346-1.909-1.22-3.004L9.503.429Z',
    gold: 'M1 2.75C1 1.784 1.784 1 2.75 1h2.5C6.216 1 7 1.784 7 2.75v2.5A1.75 1.75 0 0 1 5.25 7h-2.5A1.75 1.75 0 0 1 1 5.25Zm8 0C9 1.784 9.784 1 10.75 1h2.5c.966 0 1.75.784 1.75 1.75v2.5A1.75 1.75 0 0 1 13.25 7h-2.5A1.75 1.75 0 0 1 9 5.25Zm-8 8C1 9.784 1.784 9 2.75 9h2.5C6.216 9 7 9.784 7 10.75v2.5A1.75 1.75 0 0 1 5.25 15h-2.5A1.75 1.75 0 0 1 1 13.25Zm8 0C9 9.784 9.784 9 10.75 9h2.5c.966 0 1.75.784 1.75 1.75v2.5A1.75 1.75 0 0 1 13.25 15h-2.5A1.75 1.75 0 0 1 9 13.25Z',
  };
  const FEATURES = ['badges', 'tree', 'vscode', 'gold'].map((key) => ({ key }));
  const STAT_ICONS = {
    star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
    fork: 'M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z',
    issue:
      'M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z',
    push: 'm.427 1.927 1.215 1.215a8.002 8.002 0 1 1-1.6 5.685.75.75 0 1 1 1.493-.154 6.5 6.5 0 1 0 1.18-4.458l1.358 1.358A.25.25 0 0 1 3.896 6H.25A.25.25 0 0 1 0 5.75V2.104a.25.25 0 0 1 .427-.177ZM7.75 4a.75.75 0 0 1 .75.75v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5A.75.75 0 0 1 7.75 4Z',
  };
  const Core = window.RepoLensCore;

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

  for (const node of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-i18n]'))) {
    node.textContent = t(node.dataset.i18n);
  }
  $('token').placeholder = t('tokenPlaceholder');
  $('token-box').querySelector('summary').id = 'token-summary';
  $('token').setAttribute('aria-labelledby', 'token-summary');
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;

  const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false, error: { code: 'internal' } }));

  // ---- Özellik anahtarları ---------------------------------------------------------

  async function renderFeatures() {
    const { settings = {} } = /** @type {{ settings?: object }} */ (await chrome.storage.sync.get('settings'));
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
          const { settings: s = {} } = /** @type {{ settings?: object }} */ (await chrome.storage.sync.get('settings'));
          await chrome.storage.sync.set({ settings: { ...DEFAULTS, ...s, [key]: input.checked } });
        });

        const li = document.createElement('li');
        li.className = 'feature';
        const label = document.createElement('label');
        label.htmlFor = id;
        const badge = Object.assign(document.createElement('span'), {
          className: `feature__icon feature__icon--${key}`,
        });
        badge.append(svgIcon(ICONS[key]));
        const text = document.createElement('span');
        text.className = 'feature__text';
        text.append(
          Object.assign(document.createElement('strong'), { textContent: t(`feat_${key}`) }),
          Object.assign(document.createElement('small'), { textContent: t(`feat_${key}_desc`) }),
        );
        const sw = Object.assign(document.createElement('span'), { className: 'switch' });
        sw.append(
          input,
          Object.assign(document.createElement('span'), { className: 'switch__track', ariaHidden: 'true' }),
        );
        label.append(badge, text, sw);
        li.append(label);
        return li;
      }),
    );
  }

  // ---- Bu sayfa: açık sekmedeki repo ------------------------------------------------

  async function currentRoute() {
    try {
      // ?tab=<id>: uçtan uca testte popup ayrı sekmede açılır, hedef sekme böyle verilir.
      const forced = Number(new URLSearchParams(location.search).get('tab'));
      const [tab] = forced ? [{ id: forced }] : await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return null;
      // Sekmedeki RepoLens içerik betiğine sor: popup'ın sekme adresini okuma izni gerekmez.
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'whereAmI' });
      return res?.route?.kind === 'repo' ? res.route : null;
    } catch {
      return null; // GitHub dışı sekme ya da betik yüklenmemiş
    }
  }

  const capitalize = (s) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);

  function stat(icon, value, label) {
    const wrap = document.createElement('div');
    wrap.className = 'stat';
    const dt = document.createElement('dt');
    dt.append(svgIcon(STAT_ICONS[icon]), Object.assign(document.createElement('span'), { textContent: label }));
    const dd = Object.assign(document.createElement('dd'), { textContent: value });
    wrap.append(dd, dt);
    return wrap;
  }

  async function renderHere() {
    const route = await currentRoute();
    if (!route) return;
    const res = await send({ type: 'api', path: `repos/${route.owner}/${route.repo}` });
    if (!res?.ok) return;
    const d = res.data;
    const full = d.full_name || `${route.owner}/${route.repo}`;
    $('here-empty').hidden = true;
    $('here-repo').hidden = false;
    const name = $('here-name');
    name.textContent = full;
    name.href = d.html_url || `https://github.com/${full}`;
    if (d.owner?.avatar_url) {
      const u = new URL(d.owner.avatar_url);
      u.searchParams.set('s', '40');
      $('here-avatar').src = u.href;
      $('here-avatar').hidden = false;
    }
    $('here-private').hidden = !d.private;
    $('here-desc').textContent = d.description || '';
    $('here-desc').hidden = !d.description;
    $('here-stats').replaceChildren(
      stat('star', Core.formatCount(d.stargazers_count, locale), t('statStars')),
      stat('fork', Core.formatCount(d.forks_count, locale), t('statForks')),
      stat('issue', Core.formatCount(d.open_issues_count, locale), t('statOpen')),
    );
    $('here-meta').replaceChildren(
      svgIcon(STAT_ICONS.push),
      `${capitalize(t('statPush'))}: ${Core.relativeTime(d.pushed_at, Date.now(), locale)}`,
    );
    $('here-vscode').href = Core.editorUrls(route).vscodeDev;
    $('here-clone').addEventListener('click', async () => {
      const url = d.clone_url || `https://github.com/${full}.git`;
      try {
        await navigator.clipboard.writeText(url);
        $('here-status').textContent = t('popupCloneCopied');
      } catch {
        $('here-status').textContent = url;
      }
    });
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
    const { token } = /** @type {{ token?: string }} */ (await chrome.storage.local.get('token'));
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

  renderHere();
  renderFeatures();
  renderToken();
  renderRate();
})();
