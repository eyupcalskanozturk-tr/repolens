/**
 * ③ "VS Code'da aç" — sağ altta altın buton + seçenek menüsü.
 *   Ana tık  → vscode.dev (açık dosya/klasör korunur)
 *   Menü     → github.dev, VS Code'da yerel klon
 */
(() => {
  'use strict';
  const RL = window.RepoLens;
  const { editorUrls } = window.RepoLensCore;

  let els = null;

  function create() {
    const main = RL.el(
      'a',
      { className: 'rl-vscode__main', target: '_blank', rel: 'noopener noreferrer', title: RL.t('vscodeOpenTitle') },
      RL.icon('zap', 16),
      RL.el('span', {}, RL.t('vscodeOpen')),
    );
    const caret = RL.el(
      'button',
      {
        className: 'rl-vscode__caret',
        type: 'button',
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        'aria-label': RL.t('vscodeMore'),
        title: RL.t('vscodeMore'),
      },
      RL.icon('triangleDown', 16),
    );
    const item = (icon, label, hint) =>
      RL.el(
        'a',
        { className: 'rl-vscode__item', role: 'menuitem', target: '_blank', rel: 'noopener noreferrer' },
        RL.icon(icon, 16),
        RL.el('span', { className: 'rl-vscode__itemtext' }, RL.el('strong', {}, label), RL.el('small', {}, hint)),
      );
    const web = item('zap', 'vscode.dev', RL.t('vscodeWebHint'));
    const dev = item('globe', 'github.dev', RL.t('vscodeGithubDevHint'));
    const clone = item('download', RL.t('vscodeClone'), RL.t('vscodeCloneHint'));
    clone.removeAttribute('target');
    const menu = RL.el('div', { className: 'rl-vscode__menu', role: 'menu', hidden: true }, web, dev, clone);
    const root = RL.el(
      'div',
      { className: 'rl-vscode', id: 'rl-vscode' },
      menu,
      RL.el('div', { className: 'rl-vscode__pill' }, main, caret),
    );

    const setMenu = (open) => {
      menu.hidden = !open;
      caret.setAttribute('aria-expanded', String(open));
      if (open) web.focus();
    };
    caret.addEventListener('click', () => setMenu(menu.hidden));
    menu.addEventListener('click', () => setMenu(false));
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) {
        setMenu(false);
        caret.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !root.contains(e.target)) setMenu(false);
    });

    return { root, main, web, dev, clone };
  }

  function teardown() {
    els?.root.remove();
  }

  RL.features.push({
    id: 'vscode',
    apply({ route, settings }) {
      if (!settings.vscode || route.kind !== 'repo') return teardown();
      if (!els) els = create();
      const urls = editorUrls(route);
      els.main.href = urls.vscodeDev;
      els.web.href = urls.vscodeDev;
      els.dev.href = urls.githubDev;
      els.clone.href = urls.clone;
      if (!els.root.isConnected) document.documentElement.append(els.root);
    },
    teardown,
  });
})();
