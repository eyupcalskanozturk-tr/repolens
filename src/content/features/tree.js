/**
 * ② VS Code tarzı dosya ağacı — tüm repo sayfalarında solda sabit, yeniden boyutlandırılabilir panel.
 *
 * - Tek istekte tüm ağaç (git/trees?recursive=1); dev repolarda (truncated) klasörler tıklandıkça yüklenir.
 * - Klasör içerikleri ilk açılışta render edilir: 100k dosyalı repolarda da sayfa donmaz.
 * - Açık dosya vurgulanır, üst klasörleri otomatik açılır.
 * - Hızlı arama (bulanık), klavye ile gezinme (↑ ↓ ← → Enter, Esc).
 * - Panel <html>'in doğrudan çocuğudur: GitHub'ın Turbo geçişlerinde <body> değişse de durum korunur.
 */
(() => {
  'use strict';
  const RL = window.RepoLens;
  const Core = window.RepoLensCore;

  const MIN_W = 200;
  const MAX_W = 640;

  const state = {
    key: '', // owner/repo@ref
    owner: '',
    repo: '',
    ref: '',
    root: null,
    lazy: false,
    files: [],
    activePath: '',
    loading: null,
    ui: null, // { treeOpen, treeWidth }
    nodes: new WeakMap(), // <details> → node
  };

  let els = null;

  // ---- İskelet -------------------------------------------------------------

  function createPanel() {
    const title = RL.el('a', { className: 'rl-tree__repo', href: '/' });
    const branch = RL.el('span', { className: 'rl-tree__branch', title: RL.t('treeBranch') }, RL.icon('branch', 12), RL.el('span'));
    const closeBtn = RL.el(
      'button',
      { className: 'rl-tree__iconbtn', type: 'button', title: RL.t('treeHide'), 'aria-label': RL.t('treeHide'), on: { click: () => setOpen(false) } },
      RL.icon('sidebar'),
    );
    const collapseBtn = RL.el(
      'button',
      { className: 'rl-tree__iconbtn', type: 'button', title: RL.t('treeCollapseAll'), 'aria-label': RL.t('treeCollapseAll'), on: { click: collapseAll } },
      RL.icon('triangleDown'),
    );
    const search = RL.el('input', {
      className: 'rl-tree__search',
      type: 'search',
      placeholder: RL.t('treeSearch'),
      'aria-label': RL.t('treeSearch'),
      spellcheck: 'false',
      autocomplete: 'off',
    });
    const body = RL.el('div', { className: 'rl-tree__body', role: 'tree', 'aria-label': RL.t('treeLabel') });
    const results = RL.el('div', { className: 'rl-tree__results', role: 'listbox', hidden: true });
    const status = RL.el('div', { className: 'rl-tree__status', 'aria-live': 'polite' });
    const resizer = RL.el('div', { className: 'rl-tree__resizer', role: 'separator', 'aria-orientation': 'vertical', title: RL.t('treeResize') });

    const panel = RL.el(
      'aside',
      { className: 'rl-tree', id: 'rl-tree', 'aria-label': RL.t('treeLabel') },
      RL.el(
        'header',
        { className: 'rl-tree__header' },
        RL.el('div', { className: 'rl-tree__titlebar' }, RL.el('span', { className: 'rl-tree__label' }, RL.t('treeTitle')), collapseBtn, closeBtn),
        RL.el('div', { className: 'rl-tree__meta' }, title, branch),
        RL.el('label', { className: 'rl-tree__searchwrap' }, RL.icon('search', 14), search),
      ),
      body,
      results,
      status,
      resizer,
    );

    const toggle = RL.el(
      'button',
      { className: 'rl-tree-toggle', type: 'button', title: RL.t('treeShow'), 'aria-label': RL.t('treeShow'), on: { click: () => setOpen(true) } },
      RL.icon('sidebar'),
    );

    search.addEventListener('input', RL.debounce(() => runSearch(search.value), 80));
    search.addEventListener('keydown', onSearchKey);
    body.addEventListener('keydown', onTreeKey);
    results.addEventListener('keydown', onResultsKey);
    body.addEventListener('toggle', onToggle, true);
    resizer.addEventListener('pointerdown', startResize);

    return { panel, toggle, title, branch, search, body, results, status };
  }

  function mount() {
    if (!els) els = createPanel();
    const html = document.documentElement;
    if (!els.panel.isConnected) html.append(els.panel);
    if (!els.toggle.isConnected) html.append(els.toggle);
    applyUi();
  }

  function applyUi() {
    const html = document.documentElement;
    const { treeOpen, treeWidth } = state.ui;
    html.style.setProperty('--rl-tree-w', `${clampWidth(treeWidth)}px`);
    html.classList.add('rl-tree-on');
    html.classList.toggle('rl-tree-open', !!treeOpen);
    els.panel.hidden = !treeOpen;
    els.toggle.hidden = !!treeOpen;
  }

  function setOpen(open) {
    state.ui.treeOpen = open;
    applyUi();
    RL.saveUiState({ treeOpen: open });
    if (open) els.search.focus({ preventScroll: true });
  }

  function clampWidth(w) {
    return Math.min(MAX_W, Math.max(MIN_W, Number(w) || 300));
  }

  function startResize(e) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    document.documentElement.classList.add('rl-resizing');
    const move = (ev) => {
      state.ui.treeWidth = clampWidth(ev.clientX);
      document.documentElement.style.setProperty('--rl-tree-w', `${state.ui.treeWidth}px`);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      document.documentElement.classList.remove('rl-resizing');
      RL.saveUiState({ treeWidth: state.ui.treeWidth });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  }

  // ---- Veri ------------------------------------------------------------------

  function treePath(sha, recursive) {
    return `repos/${state.owner}/${state.repo}/git/trees/${encodeURIComponent(sha)}${recursive ? '?recursive=1' : ''}`;
  }

  async function loadTree(owner, repo, ref, fallbackRef) {
    state.owner = owner;
    state.repo = repo;
    state.ref = ref;
    state.root = null;
    state.files = [];
    state.lazy = false;

    els.title.textContent = `${owner} / ${repo}`;
    els.title.href = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    els.title.title = `${owner}/${repo}`;
    setStatus(RL.t('treeLoading'));
    els.body.replaceChildren(skeleton());

    let res = await RL.api(treePath(ref, true));
    if (!res.ok && fallbackRef && fallbackRef !== ref && res.error?.code === 'not_found') {
      state.ref = ref = fallbackRef;
      res = await RL.api(treePath(ref, true));
    }
    els.branch.lastChild.textContent = state.ref;

    if (!res.ok) return showError(res.error);

    if (res.data.truncated) {
      const shallow = await RL.api(treePath(ref, false));
      if (!shallow.ok) return showError(shallow.error);
      state.root = { name: '', path: '', type: 'tree', children: Core.childrenFromShallow('', shallow.data.tree) };
      state.lazy = true;
    } else {
      state.root = Core.buildTree(res.data.tree);
    }
    state.files = Core.flattenFiles(state.root);

    els.body.replaceChildren(renderChildren(state.root, 0));
    updateStatus(res.stale ? res.error : null);
  }

  function updateStatus(warning) {
    const parts = [];
    if (state.lazy) parts.push(RL.t('treeLazy'));
    else parts.push(RL.t('treeFileCount', [state.files.length.toLocaleString(RL.locale)]));
    if (warning) parts.push(RL.errorText(warning));
    setStatus(parts.join(' · '));
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function showError(error) {
    setStatus('');
    const retry = RL.el('button', { className: 'rl-btn', type: 'button', on: { click: () => reload() } }, RL.t('retry'));
    const settings = RL.el(
      'button',
      { className: 'rl-btn rl-btn--ghost', type: 'button', on: { click: openOptions } },
      RL.t('openSettings'),
    );
    const actions = RL.el('div', { className: 'rl-tree__actions' }, retry);
    if (['rate_limited', 'not_found', 'bad_token'].includes(error?.code)) actions.append(settings);
    els.body.replaceChildren(RL.el('div', { className: 'rl-tree__error', role: 'alert' }, RL.el('p', {}, RL.errorText(error)), actions));
  }

  function openOptions() {
    try {
      chrome.runtime.sendMessage({ type: 'openOptions' }).catch(() => {});
    } catch {
      /* eklenti yeniden yüklendiyse sayfayı yenilemek gerekir */
    }
  }

  function skeleton() {
    const wrap = RL.el('div', { className: 'rl-tree__skeleton', 'aria-hidden': 'true' });
    for (let i = 0; i < 9; i++) wrap.append(RL.el('div', { style: { width: `${45 + ((i * 37) % 45)}%` } }));
    return wrap;
  }

  let reload = () => {};

  // ---- Render ----------------------------------------------------------------

  function fileHref(path) {
    return `/${encodeURIComponent(state.owner)}/${encodeURIComponent(state.repo)}/blob/${Core.encodePath(state.ref)}/${Core.encodePath(path)}`;
  }

  function treeHref(path) {
    return `/${encodeURIComponent(state.owner)}/${encodeURIComponent(state.repo)}/tree/${Core.encodePath(state.ref)}/${Core.encodePath(path)}`;
  }

  function renderChildren(node, depth) {
    const frag = RL.el('div', { className: 'rl-tree__group', role: 'group' });
    for (const child of node.children || []) frag.append(renderNode(child, depth));
    return frag;
  }

  function renderNode(node, depth) {
    if (node.type === 'tree') {
      const summary = RL.el(
        'summary',
        { className: 'rl-row', role: 'treeitem', 'aria-expanded': 'false', title: node.path },
        RL.icon('chevron', 12, 'rl-chevron'),
        RL.icon('folder', 16, 'rl-ic-folder'),
        RL.el('span', { className: 'rl-name' }, node.name),
      );
      summary.style.setProperty('--rl-depth', depth);
      const details = RL.el('details', { className: 'rl-dir', dataset: { path: node.path, depth: String(depth) } }, summary);
      state.nodes.set(details, node);
      return details;
    }
    const isSub = node.type === 'commit';
    const a = RL.el(
      'a',
      {
        className: 'rl-row rl-file',
        role: 'treeitem',
        href: isSub ? treeHref(node.path) : fileHref(node.path),
        title: node.path,
        dataset: { path: node.path },
      },
      RL.el('span', { className: 'rl-chevron-spacer' }),
      RL.icon(isSub ? 'submodule' : 'file', 16, isSub ? 'rl-ic-sub' : 'rl-ic-file'),
      RL.el('span', { className: 'rl-name' }, node.name),
    );
    a.style.setProperty('--rl-depth', depth);
    if (node.path === state.activePath) a.setAttribute('aria-current', 'page');
    return a;
  }

  /** <details> açıldığında içeriği ilk kez render eder (gerekirse API'den yükler). */
  async function ensureRendered(details) {
    if (details.dataset.rendered) return;
    const node = state.nodes.get(details);
    if (!node) return;
    const depth = Number(details.dataset.depth) + 1;
    details.dataset.rendered = '1';
    if (node.children === null) {
      const loading = RL.el('div', { className: 'rl-row rl-muted' }, RL.t('treeLoading'));
      loading.style.setProperty('--rl-depth', depth);
      details.append(loading);
      const res = await RL.api(treePath(node.sha, false));
      loading.remove();
      if (!res.ok) {
        delete details.dataset.rendered;
        const err = RL.el('div', { className: 'rl-row rl-muted' }, RL.errorText(res.error));
        err.style.setProperty('--rl-depth', depth);
        details.append(err);
        setTimeout(() => err.remove(), 4000);
        return;
      }
      node.children = Core.childrenFromShallow(node.path, res.data.tree);
      for (const c of node.children) if (c.type !== 'tree') state.files.push(c.path);
    }
    details.append(renderChildren(node, depth));
  }

  function onToggle(e) {
    const d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('rl-dir')) return;
    d.firstElementChild?.setAttribute('aria-expanded', String(d.open));
    if (d.open) ensureRendered(d);
  }

  function findDir(path) {
    return els.body.querySelector(`details.rl-dir[data-path="${CSS.escape(path)}"]`);
  }

  async function expandTo(path) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const dir = findDir(parts.slice(0, i).join('/'));
      if (!dir) return;
      if (!dir.open) dir.open = true;
      await ensureRendered(dir);
    }
  }

  async function highlight(path) {
    // Aynı sayfada tekrar çağrıldıysa (React yeniden çizimi) kullanıcının kaydırmasını bozma.
    const marker = `${state.key}:${path}`;
    if (state.highlighted === marker && (!path || els.body.querySelector('[aria-current="page"]'))) return;
    state.highlighted = marker;
    state.activePath = path;
    els.body.querySelectorAll('[aria-current="page"]').forEach((n) => n.removeAttribute('aria-current'));
    if (!path || !state.root) return;
    await expandTo(path);
    const target =
      els.body.querySelector(`a.rl-file[data-path="${CSS.escape(path)}"]`) ||
      findDir(path)?.querySelector(':scope > summary');
    if (target) {
      target.setAttribute('aria-current', 'page');
      const r = target.getBoundingClientRect();
      const b = els.body.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) target.scrollIntoView({ block: 'center' });
    }
  }

  function collapseAll() {
    els.body.querySelectorAll('details.rl-dir[open]').forEach((d) => (d.open = false));
  }

  // ---- Arama -----------------------------------------------------------------

  function runSearch(q) {
    const query = q.trim();
    els.results.hidden = !query;
    els.body.hidden = !!query;
    if (!query) {
      els.results.replaceChildren();
      return;
    }
    const hits = Core.searchPaths(state.files, query, 150);
    if (!hits.length) {
      els.results.replaceChildren(RL.el('div', { className: 'rl-tree__empty' }, RL.t('treeNoResults')));
      return;
    }
    els.results.replaceChildren(
      ...hits.map((p) => {
        const slash = p.lastIndexOf('/');
        return RL.el(
          'a',
          { className: 'rl-result', href: fileHref(p), role: 'option', title: p },
          RL.icon('file', 14, 'rl-ic-file'),
          RL.el('span', { className: 'rl-name' }, p.slice(slash + 1)),
          slash > 0 ? RL.el('span', { className: 'rl-dirname' }, p.slice(0, slash)) : null,
        );
      }),
    );
  }

  function onSearchKey(e) {
    if (e.key === 'Escape') {
      els.search.value = '';
      runSearch('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const first = (els.results.hidden ? els.body : els.results).querySelector('a, summary');
      first?.focus();
    } else if (e.key === 'Enter' && !els.results.hidden) {
      const first = els.results.querySelector('a');
      if (first) {
        e.preventDefault();
        first.click();
      }
    }
  }

  function onResultsKey(e) {
    const items = [...els.results.querySelectorAll('a')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[Math.min(items.length - 1, i + 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i <= 0) els.search.focus();
      else items[i - 1].focus();
    } else if (e.key === 'Escape') {
      els.search.focus();
    }
  }

  function onTreeKey(e) {
    const rows = [...els.body.querySelectorAll('summary.rl-row, a.rl-row')].filter(RL.isVisible);
    const cur = document.activeElement;
    const i = rows.indexOf(cur);
    if (i === -1) return;
    const details = cur.tagName === 'SUMMARY' ? cur.parentElement : null;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        rows[Math.min(rows.length - 1, i + 1)].focus();
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (i === 0) els.search.focus();
        else rows[i - 1].focus();
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (details && !details.open) details.open = true;
        else if (details) rows[i + 1]?.focus();
        break;
      case 'ArrowLeft': {
        e.preventDefault();
        if (details?.open) {
          details.open = false;
          break;
        }
        const parent = details ? details.parentElement?.closest('details.rl-dir') : cur.closest('details.rl-dir');
        parent?.firstElementChild?.focus();
        break;
      }
      case 'Escape':
        els.search.focus();
        break;
      default:
    }
  }

  // ---- Özellik kaydı ---------------------------------------------------------

  function teardown() {
    const html = document.documentElement;
    html.classList.remove('rl-tree-on', 'rl-tree-open');
    els?.panel.remove();
    els?.toggle.remove();
  }

  RL.features.push({
    id: 'tree',
    async apply(ctx) {
      const { route, settings } = ctx;
      if (!settings.tree || route.kind !== 'repo') return teardown();

      state.ui = state.ui || (await RL.loadUiState());
      mount();

      const res = await ctx.repo;
      if (ctx.signal.aborted) return;
      if (!res?.ok) {
        if (state.key !== `${route.owner}/${route.repo}@?`) {
          state.key = `${route.owner}/${route.repo}@?`;
          state.root = null;
          reload = () => {
            state.key = '';
            document.dispatchEvent(new CustomEvent('repolens:refresh'));
          };
          els.title.textContent = `${route.owner} / ${route.repo}`;
          showError(res?.error);
        }
        return;
      }

      const defaultBranch = res.data.default_branch;
      const owner = res.data.owner?.login || route.owner;
      const repo = res.data.name || route.repo;
      let ref = defaultBranch;
      let path = '';
      if ((route.section === 'blob' || route.section === 'tree') && route.rest.length) {
        const known = [defaultBranch, state.ref].filter(Boolean);
        ({ ref, path } = Core.resolveRefPath(route.rest, known));
      }

      const key = `${owner}/${repo}@${ref}`;
      // Repo/ref değişmedikçe yeniden yükleme yok (hata durumunda da: tekrar deneme butonla).
      if (state.key !== key) {
        state.key = key;
        reload = () => (state.loading = loadTree(owner, repo, ref, defaultBranch));
        reload();
      }
      await state.loading;
      if (ctx.signal.aborted || state.key !== key) return;
      await highlight(path);
    },
    teardown,
    toggle() {
      if (!els || !els.panel.isConnected) return;
      setOpen(!state.ui.treeOpen);
    },
  });
})();
