/**
 * ① Repo istatistik rozetleri — repo ana sayfasındaki "About" bölümüne eklenir.
 * GitHub'ın class adları hash'li (ör. sidebarSection__oqw6Y8) ve değişken olduğu için
 * hedef, "About" başlığından yola çıkılarak bulunur; eski arayüz için yedek seçici vardır.
 */
(() => {
  'use strict';
  const RL = window.RepoLens;
  const { formatSize, formatCount, relativeTime, encodePath } = window.RepoLensCore;

  const CLASS = 'rl-badges';

  /** Rozetlerin ekleneceği kapsayıcılar (dar ve geniş düzen ayrı ayrı). */
  function findTargets() {
    const targets = [];
    for (const h of document.querySelectorAll('h2')) {
      if (h.textContent.trim() !== 'About') continue;
      if (h.closest('.rl-tree, footer, [role="dialog"]')) continue;
      const section = h.parentElement;
      if (section) targets.push({ section, after: section.querySelector(':scope > p') || h });
    }
    if (targets.length) return targets;

    // Eski (Rails) arayüz
    const legacy = document.querySelector('.Layout-sidebar .BorderGrid-cell');
    if (legacy) {
      const h = legacy.querySelector('h2');
      targets.push({ section: legacy, after: legacy.querySelector('p') || h || null });
    }
    return targets;
  }

  function badge({ icon, text, title, href }) {
    const tag = href ? 'a' : 'span';
    return RL.el(
      tag,
      { className: 'rl-badge', href: href || null, title, 'aria-label': title },
      RL.icon(icon, 14),
      RL.el('span', { className: 'rl-badge__text' }, text),
    );
  }

  function build(d, owner, repo) {
    const base = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const items = [
      {
        icon: 'package',
        text: formatSize(d.size, RL.locale),
        title: RL.t('badgeSizeTitle'),
      },
      {
        icon: 'clock',
        text: relativeTime(d.pushed_at, Date.now(), RL.locale),
        title: RL.t('badgePushTitle', [new Date(d.pushed_at).toLocaleString(RL.locale)]),
        href: `${base}/commits/${encodePath(d.default_branch)}`,
      },
      {
        icon: 'issue',
        text: RL.t('badgeIssues', [formatCount(d.open_issues_count, RL.locale)]),
        title: RL.t('badgeIssuesTitle'),
        href: d.has_issues ? `${base}/issues` : `${base}/pulls`,
      },
      {
        icon: 'star',
        text: formatCount(d.stargazers_count, RL.locale),
        title: RL.t('badgeStarsTitle', [d.stargazers_count.toLocaleString(RL.locale)]),
        href: `${base}/stargazers`,
      },
      {
        icon: 'fork',
        text: formatCount(d.forks_count, RL.locale),
        title: RL.t('badgeForksTitle', [d.forks_count.toLocaleString(RL.locale)]),
        href: `${base}/forks`,
      },
    ];
    if (d.license && d.license.spdx_id && d.license.spdx_id !== 'NOASSERTION') {
      items.push({ icon: 'law', text: d.license.spdx_id, title: d.license.name });
    }

    return RL.el(
      'div',
      { className: CLASS, role: 'list', 'aria-label': RL.t('badgesLabel'), dataset: { key: `${owner}/${repo}` } },
      items.map((it) => {
        const b = badge(it);
        b.setAttribute('role', 'listitem');
        return b;
      }),
    );
  }

  function teardown() {
    document.querySelectorAll(`.${CLASS}`).forEach((n) => n.remove());
  }

  RL.features.push({
    id: 'badges',
    async apply(ctx) {
      const { route, settings } = ctx;
      if (!settings.badges || route.kind !== 'repo' || route.section !== 'home') return teardown();

      const key = `${route.owner}/${route.repo}`;
      // Başka bir repodan kalmış rozetleri temizle
      document.querySelectorAll(`.${CLASS}`).forEach((n) => n.dataset.key !== key && n.remove());

      const res = await ctx.repo;
      if (!res?.ok || ctx.signal.aborted) return;

      const targets = await RL.waitFor(() => {
        const t = findTargets();
        return t.length ? t : null;
      }, { timeout: 6000, signal: ctx.signal });
      if (!targets || ctx.signal.aborted) return;

      for (const { section, after } of targets) {
        if (section.querySelector(`:scope > .${CLASS}[data-key="${CSS.escape(key)}"]`)) continue;
        const node = build(res.data, route.owner, route.repo);
        if (after && after.parentElement === section) after.after(node);
        else section.prepend(node);
      }
    },
    teardown,
  });
})();
