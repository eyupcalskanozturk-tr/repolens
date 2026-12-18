/**
 * ② VS Code tarzı dosya ağacı — tüm repo sayfalarında solda sabit, yeniden boyutlandırılabilir panel.
 *
 * - Tek istekte tüm ağaç (git/trees?recursive=1); dev repolarda (truncated) klasörler tıklandıkça yüklenir.
 * - Klasör içerikleri ilk açılışta render edilir: 100k dosyalı repolarda da sayfa donmaz.
 * - Açık dosya vurgulanır, üst klasörleri otomatik açılır.
 * - Hızlı arama (bulanık, eşleşen harfler vurgulu), klavye ile gezinme (↑ ↓ ← → Enter, Esc).
 * - Satır menüsü (⋯ ya da Shift+F10): yolu / kalıcı bağlantıyı kopyala, ham dosyayı aç, sabitle.
 * - Sabitlenen dosyalar repo başına saklanır ve panelin üstünde listelenir.
 * - Panel <html>'in doğrudan çocuğudur: GitHub'ın Turbo geçişlerinde <body> değişse de durum korunur.
 */
(() => {
  'use strict';
  const RL = window.RepoLens;
  const Core = window.RepoLensCore;

  const MIN_W = 220;
  const MAX_W = 640;
  const NARROW = 1012; // GitHub'ın "lg" kırılımı; altında panel içeriğin üstüne biner

  const state = {
    key: '', // owner/repo@ref
    owner: '',
    repo: '',
    ref: '',
    root: null,
    lazy: false,
    files: [],
    activePath: '',
    highlighted: '',
    loading: null,
    force: false, // bir sonraki yüklemede önbelleği atla (Yenile düğmesi)
    pins: [], // bu repoda sabitlenen dosya yolları
    fileSet: new Set(),
    oid: '', // state.ref'in commit SHA'sı (kalıcı bağlantı için, ilk ihtiyaçta bulunur)
    ui: null, // { treeOpen, treeWidth }
    nodes: new WeakMap(), // <details> → node
  };

  let els = null;
  let reload = () => {};

  // ---- İskelet -------------------------------------------------------------

  function iconButton(icon, label, onClick) {
    return RL.el(
      'button',
      { className: 'rl-tree__iconbtn', type: 'button', title: label, 'aria-label': label, on: { click: onClick } },
      RL.icon(icon),
    );
  }

  function createPanel() {
    const avatar = RL.el('img', {
      className: 'rl-tree__avatar',
      alt: '',
      width: 20,
      height: 20,
      loading: 'lazy',
      hidden: true,
    });
    const owner = RL.el('span', { className: 'rl-tree__owner' });
    const repo = RL.el('strong', { className: 'rl-tree__reponame' });
    const title = RL.el(
      'a',
      { className: 'rl-tree__repo', href: '/' },
      avatar,
      RL.el(
        'span',
        { className: 'rl-tree__repotext' },
        owner,
        RL.el('span', { className: 'rl-tree__slash' }, ' / '),
        repo,
      ),
    );
    const branchName = RL.el('span');
    const branch = RL.el(
      'span',
      { className: 'rl-tree__branch', title: RL.t('treeBranch') },
      RL.icon('branch', 12),
      branchName,
    );
    const count = RL.el('span', { className: 'rl-tree__count' });

    const search = RL.el('input', {
      className: 'rl-tree__search',
      type: 'search',
      placeholder: RL.t('treeSearch'),
      'aria-label': RL.t('treeSearch'),
      spellcheck: 'false',
      autocomplete: 'off',
    });
    const body = RL.el('div', { className: 'rl-tree__body', role: 'tree', 'aria-label': RL.t('treeLabel') });
    const results = RL.el('div', {
      className: 'rl-tree__results',
      role: 'listbox',
      'aria-label': RL.t('treeSearch'),
      hidden: true,
    });
    const status = RL.el('div', { className: 'rl-tree__status', 'aria-live': 'polite' });
    const resizer = RL.el('div', {
      className: 'rl-tree__resizer',
      role: 'separator',
      'aria-orientation': 'vertical',
      title: RL.t('treeResize'),
    });
    const refreshBtn = iconButton('sync', RL.t('treeRefresh'), refresh);
    refreshBtn.classList.add('rl-tree__refresh');
    // Fareyle üzerine gelinen / klavyeyle odaklanan satırın sağında tek bir "⋯" (işlemler) düğmesi
    const rowAction = RL.el(
      'button',
      {
        className: 'rl-rowaction',
        type: 'button',
        tabIndex: -1,
        title: RL.t('treeRowMenu'),
        'aria-label': RL.t('treeRowMenu'),
        'aria-haspopup': 'menu',
        hidden: true,
      },
      RL.icon('kebab', 14),
    );
    const menu = RL.el('div', { className: 'rl-menu', role: 'menu', 'aria-label': RL.t('treeRowMenu'), hidden: true });
    const pinsList = RL.el('div', { className: 'rl-pins__list', role: 'list' });
    const pins = RL.el(
      'section',
      { className: 'rl-pins', 'aria-label': RL.t('treePinned'), hidden: true },
      RL.el('div', { className: 'rl-pins__head' }, RL.icon('pin', 12), RL.el('span', {}, RL.t('treePinned'))),
      pinsList,
    );
    const toast = RL.el('div', { className: 'rl-tree__toast', role: 'status', 'aria-live': 'polite', hidden: true });

    const panel = RL.el(
      'aside',
      { className: 'rl-tree', id: 'rl-tree', 'aria-label': RL.t('treeLabel') },
      RL.el(
        'header',
        { className: 'rl-tree__header' },
        RL.el(
          'div',
          { className: 'rl-tree__titlebar' },
          title,
          refreshBtn,
          iconButton('foldUp', RL.t('treeCollapseAll'), collapseAll),
          iconButton('sidebar', RL.t('treeHide'), () => setOpen(false)),
        ),
        RL.el('div', { className: 'rl-tree__meta' }, branch, count),
        RL.el('label', { className: 'rl-tree__searchwrap' }, RL.icon('search', 14), search),
      ),
      pins,
      body,
      results,
      status,
      toast,
      menu,
      resizer,
    );
    body.append(rowAction);

    const toggle = RL.el(
      'button',
      {
        className: 'rl-tree-toggle',
        type: 'button',
        title: RL.t('treeShow'),
        'aria-label': RL.t('treeShow'),
        on: { click: () => setOpen(true) },
      },
      RL.icon('sidebar'),
    );

    search.addEventListener(
      'input',
      RL.debounce(() => runSearch(search.value), 80),
    );
    search.addEventListener('keydown', onSearchKey);
    body.addEventListener('keydown', onTreeKey);
    results.addEventListener('keydown', onResultsKey);
    body.addEventListener('toggle', onToggle, true);
    resizer.addEventListener('pointerdown', startResize);
    resizer.addEventListener('dblclick', () => setWidth(300, true));
    body.addEventListener('pointerover', (e) => showRowAction(e.target.closest?.('.rl-row:not(.rl-muted)')));
    body.addEventListener('pointerleave', () => showRowAction(null));
    body.addEventListener('focusin', (e) => showRowAction(e.target.closest?.('.rl-row')));
    body.addEventListener(
      'scroll',
      () => {
        closeMenu();
        showRowAction(null);
      },
      { passive: true },
    );
    rowAction.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!menu.hidden && menu.dataset.path === rowAction.dataset.path) return closeMenu();
      openMenu(rowAction.dataset.path, rowAction.dataset.dir === '1', rowAction);
    });
    menu.addEventListener('keydown', onMenuKey);
    pinsList.addEventListener('click', (e) => {
      const btn = e.target.closest?.('.rl-pin__remove');
      if (!btn) return;
      e.preventDefault();
      togglePin(btn.dataset.path);
    });

    return {
      panel,
      toggle,
      title,
      avatar,
      owner,
      repo,
      branchName,
      count,
      search,
      body,
      results,
      status,
      toast,
      rowAction,
      refreshBtn,
      menu,
      pins,
      pinsList,
    };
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
    const open = !!state.ui.treeOpen;
    html.style.setProperty('--rl-tree-w', `${clampWidth(state.ui.treeWidth)}px`);
    html.classList.add('rl-tree-on');
    html.classList.toggle('rl-tree-open', open);
    els.panel.hidden = !open;
    els.toggle.hidden = open;
  }

  function setOpen(open, { persist = true } = {}) {
    state.ui.treeOpen = open;
    applyUi();
    if (persist) RL.saveUiState({ treeOpen: open });
    if (open) els.search.focus({ preventScroll: true });
  }

  function clampWidth(w) {
    return Math.min(MAX_W, Math.max(MIN_W, Number(w) || 300));
  }

  function setWidth(w, persist) {
    state.ui.treeWidth = clampWidth(w);
    document.documentElement.style.setProperty('--rl-tree-w', `${state.ui.treeWidth}px`);
    if (persist) RL.saveUiState({ treeWidth: state.ui.treeWidth });
  }

  function startResize(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    document.documentElement.classList.add('rl-resizing');
    let frame = 0;
    const move = (ev) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth(ev.clientX, false));
    };
    const up = () => {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      document.documentElement.classList.remove('rl-resizing');
      RL.saveUiState({ treeWidth: state.ui.treeWidth });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  // ---- Veri ------------------------------------------------------------------

  function treePath(sha, recursive) {
    return `repos/${state.owner}/${state.repo}/git/trees/${encodeURIComponent(sha)}${recursive ? '?recursive=1' : ''}`;
  }

  function setHeader(owner, repo, avatarUrl) {
    els.owner.textContent = owner;
    els.repo.textContent = repo;
    els.title.href = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    els.title.title = `${owner}/${repo}`;
    if (avatarUrl) {
      const u = new URL(avatarUrl);
      u.searchParams.set('s', '40');
      els.avatar.src = u.href;
      els.avatar.hidden = false;
    } else {
      els.avatar.hidden = true;
    }
  }

  async function loadTree({ owner, repo, ref, fallbackRef, avatarUrl, since }) {
    const myKey = state.key;
    const force = state.force;
    state.force = false;
    els.refreshBtn.setAttribute('aria-busy', 'true');
    try {
      await loadTreeInner({ owner, repo, ref, fallbackRef, avatarUrl, since, force, myKey });
    } finally {
      if (state.key === myKey) els.refreshBtn.removeAttribute('aria-busy');
    }
  }

  async function loadTreeInner({ owner, repo, ref, fallbackRef, avatarUrl, since, force, myKey }) {
    state.owner = owner;
    state.repo = repo;
    state.ref = ref;
    state.root = null;
    state.files = [];
    state.lazy = false;
    state.highlighted = '';
    state.oid = '';
    state.fileSet = new Set();
    closeMenu();

    setHeader(owner, repo, avatarUrl);
    loadPins();
    els.branchName.textContent = ref;
    els.count.textContent = '';
    setStatus('');
    setBody(skeleton());
    els.body.setAttribute('aria-busy', 'true');

    const opts = { force, since };
    let res = await RL.api(treePath(ref, true), opts);
    if (!res.ok && fallbackRef && fallbackRef !== ref && res.error?.code === 'not_found') {
      state.ref = ref = fallbackRef;
      res = await RL.api(treePath(ref, true), opts);
    }
    if (state.key !== myKey) return; // bu arada başka repoya geçildi
    els.branchName.textContent = state.ref;
    els.body.removeAttribute('aria-busy');

    if (!res.ok) return showError(res.error);

    if (res.data.truncated) {
      const shallow = await RL.api(treePath(ref, false), opts);
      if (state.key !== myKey) return;
      if (!shallow.ok) return showError(shallow.error);
      state.root = { name: '', path: '', type: 'tree', children: Core.childrenFromShallow('', shallow.data.tree) };
      state.lazy = true;
    } else {
      state.root = Core.sumTree(Core.buildTree(res.data.tree));
    }
    state.files = Core.flattenFiles(state.root);
    state.fileSet = new Set(state.files);

    if (!state.root.children.length) {
      setBody(RL.el('div', { className: 'rl-tree__empty' }, RL.t('errEmptyRepo')));
    } else {
      setBody(renderChildren(state.root, 0));
    }
    updateCount();
    renderPins();
    const notes = [];
    if (state.lazy) notes.push(RL.t('treeLazy'));
    if (res.stale) notes.push(RL.errorText(res.error));
    setStatus(notes.join(' '));
    if (els.search.value.trim()) runSearch(els.search.value);
    await restoreOpen();
  }

  /** Ağaç gövdesini değiştirir; satır eylem düğmesini korur. */
  function setBody(...nodes) {
    els.rowAction.hidden = true;
    closeMenu();
    els.body.replaceChildren(...nodes, els.rowAction);
  }

  function updateCount() {
    els.count.textContent = state.lazy ? '' : RL.t('treeFileCount', [state.files.length.toLocaleString(RL.locale)]);
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function showError(error) {
    setStatus('');
    els.count.textContent = '';
    els.body.removeAttribute('aria-busy');
    const actions = RL.el(
      'div',
      { className: 'rl-tree__actions' },
      RL.el('button', { className: 'rl-btn', type: 'button', on: { click: () => reload() } }, RL.t('retry')),
    );
    if (['rate_limited', 'not_found', 'bad_token'].includes(error?.code)) {
      actions.append(
        RL.el(
          'button',
          { className: 'rl-btn rl-btn--ghost', type: 'button', on: { click: openOptions } },
          RL.t('openSettings'),
        ),
      );
    }
    setBody(RL.el('div', { className: 'rl-tree__error', role: 'alert' }, RL.el('p', {}, RL.errorText(error)), actions));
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
    for (let i = 0; i < 10; i++) {
      const row = RL.el('div', {}, RL.el('span'), RL.el('span', { style: { width: `${38 + ((i * 37) % 45)}%` } }));
      row.style.setProperty('--rl-depth', i % 4 === 3 ? 1 : 0);
      wrap.append(row);
    }
    return wrap;
  }

  // ---- Render ----------------------------------------------------------------

  function repoBase() {
    return `/${encodeURIComponent(state.owner)}/${encodeURIComponent(state.repo)}`;
  }

  function fileHref(path) {
    return `${repoBase()}/blob/${Core.encodePath(state.ref)}/${Core.encodePath(path)}`;
  }

  function treeHref(path) {
    return `${repoBase()}/tree/${Core.encodePath(state.ref)}/${Core.encodePath(path)}`;
  }

  function renderChildren(node, depth) {
    const group = RL.el('div', { className: 'rl-tree__group', role: 'group' });
    group.style.setProperty('--rl-depth', depth);
    for (const child of node.children || []) group.append(renderNode(child, depth));
    return group;
  }

  function renderNode(node, depth) {
    if (node.type === 'tree') {
      const summary = RL.el(
        'summary',
        { className: 'rl-row rl-row--dir', role: 'treeitem', 'aria-expanded': 'false', title: dirTitle(node) },
        RL.icon('chevron', 12, 'rl-chevron'),
        RL.icon('folder', 16, 'rl-ic-folder'),
        RL.el('span', { className: 'rl-name' }, node.name),
      );
      summary.style.setProperty('--rl-depth', depth);
      const details = RL.el(
        'details',
        { className: 'rl-dir', dataset: { path: node.path, depth: String(depth) } },
        summary,
      );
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
        title: Number.isFinite(node.size) ? `${node.path} · ${Core.formatBytes(node.size, RL.locale)}` : node.path,
        dataset: { path: node.path, kind: isSub ? 'submodule' : Core.fileKind(node.name) },
      },
      RL.el('span', { className: 'rl-chevron-spacer' }),
      RL.icon(isSub ? 'submodule' : 'file', 16, 'rl-ic-file'),
      RL.el('span', { className: 'rl-name' }, node.name),
    );
    a.style.setProperty('--rl-depth', depth);
    if (node.path === state.activePath) a.setAttribute('aria-current', 'page');
    return a;
  }

  function dirTitle(node) {
    if (!Number.isFinite(node.files)) return node.path;
    return `${node.path} · ${RL.t('treeDirInfo', [node.files.toLocaleString(RL.locale), Core.formatBytes(node.bytes, RL.locale)])}`;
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
        details.open = false;
        setStatus(RL.errorText(res.error));
        return;
      }
      node.children = Core.childrenFromShallow(node.path, res.data.tree);
      for (const c of node.children) {
        if (c.type === 'tree') continue;
        state.files.push(c.path);
        state.fileSet.add(c.path);
      }
    }
    details.append(renderChildren(node, depth));
  }

  function onToggle(e) {
    const d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('rl-dir')) return;
    d.firstElementChild?.setAttribute('aria-expanded', String(d.open));
    if (d.open) ensureRendered(d);
    if (!state.restoring) saveOpen();
  }

  // ---- Açık klasör hafızası (sekme oturumu boyunca, sayfa yenilense de) ------------

  function openKey() {
    return `repolens:open:${state.owner}/${state.repo}@${state.ref}`;
  }

  const saveOpen = RL.debounce(() => {
    if (!state.root) return;
    const paths = [...els.body.querySelectorAll('details.rl-dir[open]')].map((d) => d.dataset.path);
    try {
      if (paths.length) sessionStorage.setItem(openKey(), JSON.stringify(paths.slice(0, 300)));
      else sessionStorage.removeItem(openKey());
    } catch {
      /* depolama kapalı olabilir */
    }
  }, 300);

  async function restoreOpen() {
    let paths;
    try {
      paths = JSON.parse(sessionStorage.getItem(openKey()) || '[]');
    } catch {
      paths = [];
    }
    if (!Array.isArray(paths) || !paths.length) return;
    // Üst klasörler önce açılsın; tembel modda her klasör bir istek demek → sınırla.
    paths = paths.filter((p) => typeof p === 'string').sort((a, b) => a.split('/').length - b.split('/').length);
    if (state.lazy) paths = paths.slice(0, 15);
    state.restoring = true;
    try {
      for (const p of paths) {
        const d = findDir(p);
        if (!d) continue;
        d.open = true;
        await ensureRendered(d);
      }
    } finally {
      state.restoring = false;
    }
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

  /** Satırı panel içinde görünür yapar; sayfanın kendisini kaydırmaz. */
  function revealRow(row) {
    const body = els.body;
    const r = row.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    body.scrollTop += r.top - b.top - (b.height - r.height) / 2;
  }

  async function highlight(path) {
    // Aynı sayfada tekrar çağrıldıysa (React yeniden çizimi) kullanıcının kaydırmasını bozma.
    const marker = `${state.key}:${path}`;
    if (state.highlighted === marker) return;
    state.highlighted = marker;
    state.activePath = path;
    els.panel.querySelectorAll('[aria-current="page"]').forEach((n) => n.removeAttribute('aria-current'));
    els.pinsList.querySelector(`[data-path="${CSS.escape(path)}"]`)?.setAttribute('aria-current', 'page');
    if (!path || !state.root) return;
    await expandTo(path);
    if (state.activePath !== path) return;
    const target =
      els.body.querySelector(`a.rl-file[data-path="${CSS.escape(path)}"]`) ||
      findDir(path)?.querySelector(':scope > summary');
    if (target) {
      target.setAttribute('aria-current', 'page');
      revealRow(target);
    }
  }

  function refresh() {
    state.force = true;
    state.key = '';
    document.dispatchEvent(new CustomEvent('repolens:refresh'));
  }

  function rowPath(row) {
    if (!row) return '';
    return row.dataset.path || row.parentElement?.dataset.path || '';
  }

  function showRowAction(row) {
    const btn = els.rowAction;
    const path = rowPath(row);
    if (!row || !path) {
      if (!btn.matches(':hover')) btn.hidden = true;
      return;
    }
    const top = row.getBoundingClientRect().top - els.body.getBoundingClientRect().top + els.body.scrollTop;
    btn.style.top = `${top + 3}px`;
    btn.dataset.path = path;
    btn.dataset.dir = row.tagName === 'SUMMARY' ? '1' : '0';
    btn.hidden = false;
  }

  // ---- Satır menüsü -------------------------------------------------------------

  function menuItem(icon, label, run) {
    return RL.el(
      'button',
      {
        className: 'rl-menu__item',
        type: 'button',
        role: 'menuitem',
        tabIndex: -1,
        on: {
          click: (e) => {
            e.preventDefault();
            closeMenu({ restoreFocus: true });
            run();
          },
        },
      },
      RL.icon(icon, 16),
      RL.el('span', {}, label),
    );
  }

  let menuReturn = null;
  let menuOutside = null;

  function openMenu(path, isDir, anchor) {
    if (!path) return;
    const m = els.menu;
    const pinned = state.pins.includes(path);
    const items = [menuItem('copy', RL.t('treeCopyPath'), () => copyPath(path))];
    if (!isDir) {
      items.push(
        menuItem('link', RL.t('treeCopyPermalink'), () => copyPermalink(path)),
        menuItem('linkExternal', RL.t('treeOpenRaw'), () => openRaw(path)),
        menuItem('pin', pinned ? RL.t('treeUnpin') : RL.t('treePin'), () => togglePin(path)),
      );
    }
    m.replaceChildren(...items);
    m.dataset.path = path;
    m.hidden = false;
    // Düğmenin altına, panelin içinde kalacak şekilde yerleştir
    const pr = els.panel.getBoundingClientRect();
    const ar = anchor.getBoundingClientRect();
    const mh = m.offsetHeight;
    let top = ar.bottom - pr.top + 4;
    if (top + mh > pr.height - 8) top = Math.max(8, ar.top - pr.top - mh - 4);
    m.style.top = `${top}px`;
    m.style.right = `${Math.max(8, pr.right - ar.right)}px`;
    anchor.setAttribute('aria-expanded', 'true');
    menuReturn = document.activeElement;
    items[0].focus();
    menuOutside = (e) => {
      if (!m.contains(e.target) && e.target !== els.rowAction && !els.rowAction.contains(e.target)) closeMenu();
    };
    document.addEventListener('pointerdown', menuOutside, true);
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!els || els.menu.hidden) return;
    els.menu.hidden = true;
    els.rowAction.removeAttribute('aria-expanded');
    document.removeEventListener('pointerdown', menuOutside, true);
    if (restoreFocus && menuReturn?.isConnected && menuReturn !== document.body)
      menuReturn.focus({ preventScroll: true });
    menuReturn = null;
  }

  function onMenuKey(e) {
    const items = [...els.menu.querySelectorAll('.rl-menu__item')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeMenu({ restoreFocus: true });
    }
  }

  async function commitOid() {
    if (state.oid) return state.oid;
    const script = document.querySelector('script[data-target="react-app.embeddedData"]');
    const fromPage = script ? Core.oidFromEmbeddedData(script.textContent, state.ref) : '';
    if (fromPage) return (state.oid = fromPage);
    if (/^[0-9a-f]{40}$/.test(state.ref)) return (state.oid = state.ref);
    const res = await RL.api(`repos/${state.owner}/${state.repo}/commits/${encodeURIComponent(state.ref)}`);
    if (res.ok && /^[0-9a-f]{40}$/.test(res.data?.sha || '')) return (state.oid = res.data.sha);
    showToast(RL.errorText(res.error));
    return '';
  }

  async function copyPermalink(path) {
    const oid = await commitOid();
    if (!oid) return;
    const url = Core.permalink(state.owner, state.repo, oid, path);
    const ok = await RL.copyText(url);
    showToast(ok ? RL.t('treeCopiedPermalink', [oid.slice(0, 7)]) : RL.t('treeCopyFailed'));
  }

  function openRaw(path) {
    const url = `https://github.com${repoBase()}/raw/${Core.encodePath(state.ref)}/${Core.encodePath(path)}`;
    window.open(url, '_blank', 'noopener');
  }

  // ---- Sabitlenen dosyalar ----------------------------------------------------------

  function pinKey() {
    return `pins:${state.owner}/${state.repo}`.toLowerCase();
  }

  async function loadPins() {
    const key = pinKey();
    let list;
    try {
      list = (await chrome.storage.local.get(key))[key] || [];
    } catch {
      list = [];
    }
    if (pinKey() !== key) return; // bu arada başka repoya geçildi
    state.pins = Array.isArray(list) ? list.filter((p) => typeof p === 'string') : [];
    renderPins();
  }

  async function togglePin(path) {
    const key = pinKey();
    const has = state.pins.includes(path);
    state.pins = has ? state.pins.filter((p) => p !== path) : [...state.pins, path].slice(-20);
    renderPins();
    showToast(has ? RL.t('treeUnpinned', [path]) : RL.t('treePinnedToast', [path]));
    try {
      if (state.pins.length) await chrome.storage.local.set({ [key]: state.pins });
      else await chrome.storage.local.remove(key);
    } catch {
      /* eklenti yeniden yüklendiyse kalıcı olmaz */
    }
  }

  function renderPins() {
    if (!els) return;
    // Ağaç yüklüyse yalnızca hâlâ var olan dosyaları göster (tembel modda bilinmeyenleri de tut)
    const visible = state.pins.filter((p) => !state.root || state.lazy || state.fileSet.has(p));
    els.pins.hidden = !visible.length;
    els.pinsList.replaceChildren(
      ...visible.map((p) => {
        const slash = p.lastIndexOf('/');
        const name = p.slice(slash + 1);
        const row = RL.el(
          'div',
          { className: 'rl-pin', role: 'listitem' },
          RL.el(
            'a',
            {
              className: 'rl-row rl-pin__link',
              href: fileHref(p),
              title: p,
              dataset: { path: p, kind: Core.fileKind(name) },
            },
            RL.icon('file', 16, 'rl-ic-file'),
            RL.el('span', { className: 'rl-name' }, name),
            slash > 0 ? RL.el('span', { className: 'rl-dirname' }, p.slice(0, slash)) : null,
          ),
          RL.el(
            'button',
            {
              className: 'rl-pin__remove',
              type: 'button',
              title: RL.t('treeUnpin'),
              'aria-label': `${RL.t('treeUnpin')}: ${name}`,
              dataset: { path: p },
            },
            RL.icon('x', 14),
          ),
        );
        if (p === state.activePath) row.firstElementChild.setAttribute('aria-current', 'page');
        return row;
      }),
    );
  }

  let toastTimer = 0;
  function showToast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (els.toast.hidden = true), 1800);
  }

  async function copyPath(path) {
    if (!path) return;
    const ok = await RL.copyText(path);
    showToast(ok ? RL.t('treeCopied', [path]) : RL.t('treeCopyFailed'));
  }

  function collapseAll() {
    els.body.querySelectorAll('details.rl-dir[open]').forEach((d) => (d.open = false));
    els.body.scrollTop = 0;
  }

  // ---- Arama -----------------------------------------------------------------

  /** Metni eşleşen aralıklarla <mark> içeren düğümlere böler (innerHTML kullanmadan). */
  function highlighted(text, query) {
    const ranges = Core.matchRanges(text, query);
    if (!ranges.length) return [text];
    const out = [];
    let pos = 0;
    for (const [s, e] of ranges) {
      if (s > pos) out.push(text.slice(pos, s));
      out.push(RL.el('mark', { className: 'rl-mark' }, text.slice(s, e)));
      pos = e;
    }
    out.push(text.slice(pos));
    return out;
  }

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
        const name = p.slice(slash + 1);
        // Önce dosya adında vurgula; eşleşme yolda kalıyorsa klasör kısmında vurgula.
        const inName = Core.matchRanges(name, query).length > 0;
        return RL.el(
          'a',
          {
            className: 'rl-result',
            href: fileHref(p),
            role: 'option',
            title: p,
            dataset: { kind: Core.fileKind(name) },
          },
          RL.icon('file', 16, 'rl-ic-file'),
          RL.el('span', { className: 'rl-name' }, inName ? highlighted(name, query) : name),
          slash > 0
            ? RL.el(
                'span',
                { className: 'rl-dirname' },
                inName ? p.slice(0, slash) : highlighted(p.slice(0, slash), query),
              )
            : null,
        );
      }),
    );
  }

  function onSearchKey(e) {
    if (e.key === 'Escape') {
      if (els.search.value) {
        els.search.value = '';
        runSearch('');
      } else {
        els.search.blur();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const first = els.results.hidden
        ? [...els.body.querySelectorAll('summary.rl-row, a.rl-row')].find(RL.isVisible)
        : els.results.querySelector('a');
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
    /** @type {HTMLElement[]} */
    const rows = [...els.body.querySelectorAll('summary.rl-row, a.rl-row')].filter(RL.isVisible);
    const cur = /** @type {HTMLElement} */ (document.activeElement);
    const i = rows.indexOf(cur);
    if (i === -1) return;
    const details = cur.tagName === 'SUMMARY' ? /** @type {HTMLDetailsElement} */ (cur.parentElement) : null;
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
        /** @type {HTMLElement | null | undefined} */ (parent?.firstElementChild)?.focus();
        break;
      }
      case 'Home':
        e.preventDefault();
        rows[0]?.focus();
        break;
      case 'End':
        e.preventDefault();
        rows[rows.length - 1]?.focus();
        break;
      case 'Escape':
        els.search.focus();
        break;
      case 'ContextMenu':
      case 'F10':
        if (e.key === 'F10' && !e.shiftKey) break;
        e.preventDefault();
        showRowAction(cur);
        openMenu(rowPath(cur), cur.tagName === 'SUMMARY', els.rowAction);
        break;
      case 'c':
      case 'C':
        if ((e.ctrlKey || e.metaKey) && !String(window.getSelection())) {
          e.preventDefault();
          copyPath(rowPath(cur));
        }
        break;
      default:
    }
  }

  // ---- Ref tespiti ------------------------------------------------------------

  /** GitHub'ın gömülü React verisindeki ref (eğik çizgili dal adları için ipucu). */
  function pageRefHint() {
    const script = document.querySelector('script[data-target="react-app.embeddedData"]');
    return script ? Core.refFromEmbeddedData(script.textContent) : '';
  }

  // ---- Özellik kaydı ---------------------------------------------------------

  function teardown() {
    const html = document.documentElement;
    html.classList.remove('rl-tree-on', 'rl-tree-open');
    closeMenu();
    els?.panel.remove();
    els?.toggle.remove();
  }

  RL.features.push({
    id: 'tree',
    async apply(ctx) {
      const { route, settings } = ctx;
      if (!settings.tree || route.kind !== 'repo') return teardown();

      if (!state.ui) {
        state.ui = await RL.loadUiState();
        // Dar ekranda panel içeriğin üstünü kapatır: bu oturum için kapalı başla (tercih değişmez).
        if (window.innerWidth < NARROW) state.ui.treeOpen = false;
      }
      mount();

      const res = await ctx.repo;
      if (ctx.signal.aborted) return;
      if (!res?.ok) {
        const errKey = `${route.owner}/${route.repo}@?`;
        if (state.key !== errKey) {
          state.key = errKey;
          state.root = null;
          setHeader(route.owner, route.repo, '');
          els.branchName.textContent = '—';
          reload = () => {
            state.key = '';
            document.dispatchEvent(new CustomEvent('repolens:refresh'));
          };
          showError(res?.error);
        }
        return;
      }

      const d = res.data;
      const defaultBranch = d.default_branch;
      const owner = d.owner?.login || route.owner;
      const repo = d.name || route.repo;
      let ref = defaultBranch;
      let path = '';
      if ((route.section === 'blob' || route.section === 'tree') && route.rest.length) {
        ({ ref, path } = Core.resolveRefPath(route.rest, [defaultBranch, state.ref, pageRefHint()]));
      }

      // Anahtar push zamanını da içerir: repoya push gelince ağaç kendiliğinden tazelenir.
      const since = Date.parse(d.pushed_at) || 0;
      const key = `${owner}/${repo}@${ref}#${since}`;
      // Repo/ref/push değişmedikçe yeniden yükleme yok (hata durumunda da: tekrar deneme butonla).
      if (state.key !== key) {
        state.key = key;
        const args = { owner, repo, ref, fallbackRef: defaultBranch, avatarUrl: d.owner?.avatar_url, since };
        reload = () => (state.loading = loadTree(args));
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
