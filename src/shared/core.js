/**
 * RepoLens — saf (DOM'suz, chrome API'siz) yardımcılar.
 * Content script, service worker ve Node testleri aynı dosyayı kullanır.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RepoLensCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** github.com'da kullanıcı/repo adı olamayacak ilk yol parçaları. */
  const RESERVED = new Set([
    'about',
    'account',
    'apps',
    'blog',
    'business',
    'codespaces',
    'collections',
    'contact',
    'copilot',
    'customer-stories',
    'dashboard',
    'discussions',
    'enterprise',
    'events',
    'explore',
    'features',
    'github-copilot',
    'issues',
    'join',
    'login',
    'logout',
    'marketplace',
    'mobile',
    'models',
    'new',
    'nonprofit',
    'notifications',
    'organizations',
    'orgs',
    'password_reset',
    'pricing',
    'pulls',
    'readme',
    'resources',
    'search',
    'security',
    'sessions',
    'settings',
    'signup',
    'site',
    'solutions',
    'sponsors',
    'stars',
    'team',
    'topics',
    'trending',
    'users',
    'watching',
  ]);

  const NAME_RE = /^[A-Za-z0-9_.-]+$/;

  function safeDecode(s) {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  }

  /**
   * GitHub URL yolunu çözümler.
   * @param {string} pathname  ör. "/owner/repo/blob/main/src/a.js"
   * @returns {{kind:'repo', owner:string, repo:string, section:string, rest:string[]}
   *          | {kind:'profile', user:string} | {kind:'other'}}
   */
  function parseRoute(pathname) {
    const parts = String(pathname || '/')
      .split('/')
      .filter(Boolean)
      .map(safeDecode);
    if (parts.length === 0) return { kind: 'other' };
    const [owner, repo, section, ...rest] = parts;
    if (RESERVED.has(owner.toLowerCase()) || !NAME_RE.test(owner)) return { kind: 'other' };
    if (!repo) return { kind: 'profile', user: owner };
    if (!NAME_RE.test(repo)) return { kind: 'other' };
    return {
      kind: 'repo',
      owner,
      repo: repo.replace(/\.git$/, ''),
      section: section || 'home',
      // tree/blob sayfalarında ref ve yol karışık gelir ("feature/x/src/a.js"),
      // ayrıştırma bilinen ref ile resolveRefPath() içinde yapılır.
      rest: section ? rest : [],
    };
  }

  /**
   * tree/blob URL parçalarını bilinen bir ref listesine göre ref + yol olarak ayırır.
   * "feature/x/src/a.js" + ["main","feature/x"] → { ref:"feature/x", path:"src/a.js" }
   */
  function resolveRefPath(rest, knownRefs) {
    const joined = rest.join('/');
    const sorted = [...new Set(knownRefs.filter(Boolean))].sort((a, b) => b.length - a.length);
    for (const ref of sorted) {
      if (joined === ref) return { ref, path: '' };
      if (joined.startsWith(ref + '/')) return { ref, path: joined.slice(ref.length + 1) };
    }
    return { ref: rest[0] || '', path: rest.slice(1).join('/') };
  }

  /** Yol parçalarını URL için kodlar ("/" korunur). */
  function encodePath(p) {
    return String(p).split('/').map(encodeURIComponent).join('/');
  }

  /**
   * git/trees API'sinin düz listesini sıralı bir ağaca dönüştürür.
   * @param {{path:string, type:string, sha?:string, size?:number}[]} entries
   */
  function buildTree(entries) {
    const root = { name: '', path: '', type: 'tree', children: [] };
    const index = new Map([['', root]]);

    const ensureDir = (dirPath) => {
      if (index.has(dirPath)) return index.get(dirPath);
      const slash = dirPath.lastIndexOf('/');
      const parent = ensureDir(slash === -1 ? '' : dirPath.slice(0, slash));
      const node = { name: dirPath.slice(slash + 1), path: dirPath, type: 'tree', children: [] };
      parent.children.push(node);
      index.set(dirPath, node);
      return node;
    };

    for (const e of entries || []) {
      if (!e || !e.path) continue;
      if (e.type === 'tree') {
        const node = ensureDir(e.path);
        if (e.sha) node.sha = e.sha;
        continue;
      }
      const slash = e.path.lastIndexOf('/');
      const parent = ensureDir(slash === -1 ? '' : e.path.slice(0, slash));
      parent.children.push({
        name: e.path.slice(slash + 1),
        path: e.path,
        type: e.type === 'commit' ? 'commit' : 'blob',
        sha: e.sha,
        ...(Number.isFinite(e.size) ? { size: e.size } : {}),
      });
    }
    sortTree(root);
    return root;
  }

  const collator =
    typeof Intl !== 'undefined'
      ? new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
      : { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) };

  function compareNodes(a, b) {
    const da = a.type === 'tree' ? 0 : 1;
    const db = b.type === 'tree' ? 0 : 1;
    return da - db || collator.compare(a.name, b.name);
  }

  function sortTree(node) {
    if (!node.children) return;
    node.children.sort(compareNodes);
    for (const c of node.children) sortTree(c);
  }

  /** Tembel yüklenen (non-recursive) bir dizin listesini düğümlere çevirir. */
  function childrenFromShallow(parentPath, entries) {
    const prefix = parentPath ? parentPath + '/' : '';
    return (entries || [])
      .map((e) => ({
        name: e.path,
        path: prefix + e.path,
        type: e.type === 'tree' ? 'tree' : e.type === 'commit' ? 'commit' : 'blob',
        sha: e.sha,
        ...(Number.isFinite(e.size) ? { size: e.size } : {}),
        ...(e.type === 'tree' ? { children: null } : {}),
      }))
      .sort(compareNodes);
  }

  /** Ağaçtaki tüm dosya yollarını düz listede toplar (arama için). */
  function flattenFiles(root) {
    const out = [];
    const walk = (n) => {
      if (!n.children) return;
      for (const c of n.children) {
        if (c.type === 'tree') walk(c);
        else out.push(c.path);
      }
    };
    walk(root);
    return out;
  }

  /**
   * Basit bulanık dosya araması. Dosya adında eşleşme > yolda ardışık eşleşme > alt dizi.
   * @returns {string[]} en iyi `limit` sonuç
   */
  function searchPaths(paths, query, limit = 100) {
    const q = String(query || '')
      .trim()
      .toLowerCase();
    if (!q) return [];
    const scored = [];
    for (const p of paths) {
      const lower = p.toLowerCase();
      const base = lower.slice(lower.lastIndexOf('/') + 1);
      const dot = base.lastIndexOf('.');
      const stem = dot > 0 ? base.slice(0, dot) : base;
      let score = -1;
      if (base === q) score = 1000;
      else if (stem === q) score = 950;
      else if (base.startsWith(q)) score = 800;
      else if (base.includes(q)) score = 600;
      else if (lower.includes(q)) score = 400;
      else if (isSubsequence(q, lower)) score = 100;
      if (score >= 0) scored.push([score - lower.length / 1000, p]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, limit).map((s) => s[1]);
  }

  function isSubsequence(q, s) {
    let i = 0;
    for (let j = 0; j < s.length && i < q.length; j++) if (s[j] === q[i]) i++;
    return i === q.length;
  }

  /** GitHub API "size" alanı KB cinsindendir. */
  function formatSize(kb, locale = 'en') {
    const nf = (max) => new Intl.NumberFormat(locale, { maximumFractionDigits: max });
    if (!Number.isFinite(kb) || kb < 0) return '—';
    if (kb < 1024) return `${nf(kb < 10 ? 1 : 0).format(kb)} KB`;
    const mb = kb / 1024;
    if (mb < 1024) return `${nf(mb < 10 ? 1 : 0).format(mb)} MB`;
    return `${nf(1).format(mb / 1024)} GB`;
  }

  /** Bayt cinsinden boyut (git/trees "size" alanı baytır). */
  function formatBytes(bytes, locale = 'en') {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${new Intl.NumberFormat(locale).format(bytes)} B`;
    return formatSize(bytes / 1024, locale);
  }

  function formatCount(n, locale = 'en') {
    if (!Number.isFinite(n)) return '—';
    // Türkçede kısa biçim "15 B" bayt gibi okunur; uzun biçim "15 bin" daha açık.
    const compactDisplay = /^tr\b/i.test(locale) ? 'long' : 'short';
    return new Intl.NumberFormat(locale, { notation: 'compact', compactDisplay, maximumFractionDigits: 1 }).format(n);
  }

  /** "2 gün önce", "yesterday" gibi göreli zaman. */
  function relativeTime(date, now = Date.now(), locale = 'en') {
    const t = new Date(date).getTime();
    if (!Number.isFinite(t)) return '—';
    // "dün" / "yesterday" gibi kelimeler yalnızca ±1 için; 2+ için hep sayı ("2 gün önce", "evvelsi gün" değil).
    const auto = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    const always = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
    const sec = Math.round((t - now) / 1000);
    const abs = Math.abs(sec);
    /** @type {[Intl.RelativeTimeFormatUnit, number][]} */
    const units = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
    ];
    for (const [unit, s] of units) {
      if (abs >= s) {
        const v = Math.round(sec / s);
        return (Math.abs(v) <= 1 ? auto : always).format(v, unit);
      }
    }
    return auto.format(0, 'second');
  }

  /**
   * vscode.dev / github.dev / yerel klon bağlantıları.
   * Yalnızca bilinen bölümler (tree, blob, pull/N) korunur; diğerleri repo köküne gider.
   */
  function editorUrls(route) {
    const base = `${encodeURIComponent(route.owner)}/${encodeURIComponent(route.repo)}`;
    let suffix = '';
    if ((route.section === 'tree' || route.section === 'blob') && route.rest.length) {
      suffix = `/${route.section}/${encodePath(route.rest.join('/'))}`;
    } else if (route.section === 'pull' && /^\d+$/.test(route.rest[0] || '')) {
      suffix = `/pull/${route.rest[0]}`;
    }
    const cloneUrl = `https://github.com/${base}.git`;
    return {
      vscodeDev: `https://vscode.dev/github/${base}${suffix}`,
      githubDev: `https://github.dev/${base}${suffix}`,
      clone: `vscode://vscode.git/clone?url=${encodeURIComponent(cloneUrl)}`,
    };
  }

  /**
   * Service worker'ın yalnızca bu GitHub API yollarına istek atmasına izin verilir.
   * İçerik betiğinden gelen keyfi yollar reddedilir.
   */
  const API_ALLOW = [
    /^repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,
    /^repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/git\/trees\/[^?#\s]+(\?recursive=1)?$/,
    /^repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/commits\/[^?#\s]+$/,
    /^rate_limit$/,
    /^user$/,
  ];

  function isAllowedApiPath(path) {
    if (typeof path !== 'string' || path.length > 512 || path.includes('..')) return false;
    return API_ALLOW.some((re) => re.test(path));
  }

  /**
   * Dosya adından ikon rengi için tür çıkarır (VS Code dosya ikonlarına benzer gruplama).
   */
  const SPECIAL_FILES = new Map([
    ['package.json', 'npm'],
    ['package-lock.json', 'lock'],
    ['yarn.lock', 'lock'],
    ['pnpm-lock.yaml', 'lock'],
    ['bun.lockb', 'lock'],
    ['composer.lock', 'lock'],
    ['cargo.lock', 'lock'],
    ['dockerfile', 'docker'],
    ['docker-compose.yml', 'docker'],
    ['docker-compose.yaml', 'docker'],
    ['.gitignore', 'git'],
    ['.gitattributes', 'git'],
    ['.gitmodules', 'git'],
    ['license', 'license'],
    ['license.md', 'license'],
    ['license.txt', 'license'],
    ['copying', 'license'],
    ['readme', 'readme'],
    ['readme.md', 'readme'],
    ['readme.txt', 'readme'],
    ['makefile', 'shell'],
  ]);
  const EXT_KINDS = {
    js: 'js',
    mjs: 'js',
    cjs: 'js',
    jsx: 'react',
    ts: 'ts',
    mts: 'ts',
    cts: 'ts',
    tsx: 'react',
    json: 'json',
    jsonc: 'json',
    json5: 'json',
    md: 'md',
    mdx: 'md',
    markdown: 'md',
    rst: 'md',
    css: 'css',
    scss: 'css',
    sass: 'css',
    less: 'css',
    html: 'html',
    htm: 'html',
    vue: 'vue',
    svelte: 'svelte',
    astro: 'html',
    py: 'py',
    pyi: 'py',
    ipynb: 'py',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'java',
    kts: 'java',
    scala: 'java',
    cs: 'cs',
    fs: 'cs',
    vb: 'cs',
    csproj: 'cs',
    sln: 'cs',
    xaml: 'cs',
    php: 'php',
    rb: 'ruby',
    swift: 'swift',
    dart: 'dart',
    move: 'move',
    sol: 'move',
    c: 'c',
    h: 'c',
    cpp: 'c',
    cc: 'c',
    hpp: 'c',
    sh: 'shell',
    bash: 'shell',
    zsh: 'shell',
    ps1: 'shell',
    bat: 'shell',
    cmd: 'shell',
    yml: 'yaml',
    yaml: 'yaml',
    toml: 'yaml',
    ini: 'yaml',
    env: 'yaml',
    xml: 'yaml',
    editorconfig: 'yaml',
    png: 'image',
    jpg: 'image',
    jpeg: 'image',
    gif: 'image',
    svg: 'image',
    webp: 'image',
    ico: 'image',
    avif: 'image',
    sql: 'sql',
    db: 'sql',
    mdf: 'sql',
    zip: 'archive',
    gz: 'archive',
    tar: 'archive',
    rar: 'archive',
    '7z': 'archive',
    txt: 'text',
    log: 'text',
    csv: 'text',
  };

  function fileKind(name) {
    const lower = String(name || '').toLowerCase();
    if (SPECIAL_FILES.has(lower)) return SPECIAL_FILES.get(lower);
    if (lower.startsWith('.env')) return 'yaml';
    if (lower.startsWith('dockerfile')) return 'docker';
    const dot = lower.lastIndexOf('.');
    if (dot === -1) return 'file';
    return EXT_KINDS[lower.slice(dot + 1)] || (dot === 0 ? 'yaml' : 'file');
  }

  /**
   * Arama sonucunda vurgulanacak karakter aralıkları ([başlangıç, bitiş) çiftleri).
   * Önce ardışık eşleşme, yoksa alt dizi harfleri.
   */
  function matchRanges(text, query) {
    const s = String(text || '').toLowerCase();
    const q = String(query || '')
      .trim()
      .toLowerCase();
    if (!q) return [];
    const at = s.indexOf(q);
    if (at !== -1) return [[at, at + q.length]];
    const ranges = [];
    let i = 0;
    for (let j = 0; j < s.length && i < q.length; j++) {
      if (s[j] !== q[i]) continue;
      const last = ranges[ranges.length - 1];
      if (last && last[1] === j) last[1] = j + 1;
      else ranges.push([j, j + 1]);
      i++;
    }
    return i === q.length ? ranges : [];
  }

  /** GitHub'ın sayfaya gömdüğü React verisinden ref adını çıkarır (yoksa ''). */
  /**
   * Klasör başına toplam dosya sayısı ve bayt (buildTree çıktısında, yerinde).
   * Tembel modda alt klasörler bilinmediği için yalnızca tam ağaçta anlamlıdır.
   */
  function sumTree(node) {
    let files = 0;
    let bytes = 0;
    for (const c of node.children || []) {
      if (c.type === 'tree') {
        sumTree(c);
        files += c.files || 0;
        bytes += c.bytes || 0;
      } else if (c.type === 'blob') {
        files += 1;
        bytes += Number.isFinite(c.size) ? c.size : 0;
      }
    }
    node.files = files;
    node.bytes = bytes;
    return node;
  }

  /** Gömülü refInfo'dan commit SHA'sı; yalnızca ref adı eşleşiyorsa. */
  function oidFromEmbeddedData(json, ref) {
    const m = /"refInfo":\{([^{}]*)\}/.exec(String(json || ''));
    if (!m) return '';
    try {
      const info = JSON.parse(`{${m[1]}}`);
      return info.name === ref && /^[0-9a-f]{40}$/.test(info.currentOid || '') ? info.currentOid : '';
    } catch {
      return '';
    }
  }

  /** Dosyanın değişmeyen (commit'e sabit) GitHub adresi. */
  function permalink(owner, repo, sha, path) {
    return `https://github.com/${owner}/${repo}/blob/${sha}/${encodePath(path)}`;
  }

  function refFromEmbeddedData(json) {
    const m = /"refInfo":\{"name":("(?:[^"\\]|\\.)*")/.exec(String(json || ''));
    if (!m) return '';
    try {
      return JSON.parse(m[1]);
    } catch {
      return '';
    }
  }

  return {
    fileKind,
    matchRanges,
    refFromEmbeddedData,
    sumTree,
    permalink,
    oidFromEmbeddedData,
    parseRoute,
    resolveRefPath,
    encodePath,
    buildTree,
    childrenFromShallow,
    flattenFiles,
    searchPaths,
    formatSize,
    formatBytes,
    formatCount,
    relativeTime,
    editorUrls,
    isAllowedApiPath,
    RESERVED,
  };
});
