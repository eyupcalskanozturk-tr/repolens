/**
 * ① Repo istatistik rozetleri — repo ana sayfasındaki "About" bölümüne eklenir.
 * GitHub'ın class adları hash'li (ör. sidebarSection__oqw6Y8) ve değişken olduğu için
 * hedef, "About" başlığından yola çıkılarak bulunur; eski arayüz için yedek seçici vardır.
 *
 * Görünüm: değer + kısa etiketten oluşan sade bir istatistik ızgarası. Bağlantılı
 * kutucuklar ilgili sayfaya gider (yıldızlar, fork'lar, commit geçmişi, issue'lar).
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
      if (h.closest('#rl-tree, footer, [role="dialog"]')) continue;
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

  function tile({ icon, value, label, title, href }) {
    return RL.el(
      href ? 'a' : 'div',
      { className: 'rl-stat', href: href || null, title, role: 'listitem' },
      RL.el(
        'span',
        { className: 'rl-stat__value' },
        RL.icon(icon, 14),
        RL.el('span', { className: 'rl-stat__num' }, value),
      ),
      RL.el('span', { className: 'rl-stat__label' }, label),
    );
  }

  function build(d, owner, repo) {
    const base = `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const pushed = new Date(d.pushed_at);
    const items = [
      {
        icon: 'clock',
        value: relativeTime(d.pushed_at, Date.now(), RL.locale),
        label: RL.t('statPush'),
        title: RL.t('badgePushTitle', [pushed.toLocaleString(RL.locale)]),
        href: `${base}/commits/${encodePath(d.default_branch)}`,
      },
      {
        icon: 'package',
        value: formatSize(d.size, RL.locale),
        label: RL.t('statSize'),
        title: RL.t('badgeSizeTitle'),
      },
      {
        icon: 'issue',
        value: formatCount(d.open_issues_count, RL.locale),
        label: RL.t('statOpen'),
        title: RL.t('badgeIssuesTitle'),
        href: d.has_issues ? `${base}/issues` : `${base}/pulls`,
      },
      {
        icon: 'star',
        value: formatCount(d.stargazers_count, RL.locale),
        label: RL.t('statStars'),
        title: RL.t('badgeStarsTitle', [d.stargazers_count.toLocaleString(RL.locale)]),
        href: `${base}/stargazers`,
      },
      {
        icon: 'fork',
        value: formatCount(d.forks_count, RL.locale),
        label: RL.t('statForks'),
        title: RL.t('badgeForksTitle', [d.forks_count.toLocaleString(RL.locale)]),
        href: `${base}/forks`,
      },
    ];
    const spdx = d.license?.spdx_id;
    items.push(
      spdx && spdx !== 'NOASSERTION'
        ? { icon: 'law', value: spdx, label: RL.t('statLicense'), title: d.license.name }
        : { icon: 'law', value: '—', label: RL.t('statLicense'), title: RL.t('statNoLicense') },
    );

    return RL.el(
      'div',
      { className: CLASS, role: 'list', 'aria-label': RL.t('badgesLabel'), dataset: { key: `${owner}/${repo}` } },
      items.map(tile),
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
      document
        .querySelectorAll(`.${CLASS}`)
        .forEach((n) => n instanceof HTMLElement && n.dataset.key !== key && n.remove());

      const res = await ctx.repo;
      if (!res?.ok || ctx.signal.aborted) return;

      const targets = await RL.waitFor(
        () => {
          const t = findTargets();
          return t.length ? t : null;
        },
        { timeout: 8000, signal: ctx.signal },
      );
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
