/**
 * Uçtan uca duman testi: eklentiyi gerçek Chromium'a yükler, canlı github.com üzerinde 4 özelliği doğrular.
 *   npm run test:e2e            (headless)
 *   HEADED=1 npm run test:e2e   (pencereyi göster)
 * Not: Token'sız GitHub API limiti saatte 60 istektir; bu test ~4 istek kullanır.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = path.join(root, '.scratch', 'shots');
fs.mkdirSync(shots, { recursive: true });

const REPO = process.env.REPO || 'sindresorhus/got';
const USER = REPO.split('/')[0];

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'repolens-e2e-'));
const context = await chromium.launchPersistentContext(userData, {
  channel: 'chromium',
  headless: !process.env.HEADED,
  viewport: { width: 1440, height: 900 },
  locale: 'tr-TR',
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--lang=tr'],
});

const errors = [];
try {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = sw.url().split('/')[2];
  check('Service worker yüklendi', !!extId, extId);
  // İsteğe bağlı: GITHUB_TOKEN verilirse API sınırı saatte 60 yerine 5.000 olur. Token yazdırılmaz.
  if (process.env.GITHUB_TOKEN) {
    await sw.evaluate((token) => chrome.storage.local.set({ token }), process.env.GITHUB_TOKEN);
    console.log('ℹ GitHub token ile çalışılıyor (saatte 5.000 istek)');
  }

  const page = await context.newPage();
  page.setDefaultNavigationTimeout(60000); // canlı GitHub zaman zaman yavaş
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://github.com' });
  page.on('console', (m) => m.type() === 'error' && /RepoLens|rl-/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  const warnings = [];
  page.on(
    'console',
    (m) => m.type() === 'warning' && /RepoLens/.test(m.text()) && warnings.push(m.text().slice(0, 300)),
  );

  /**
   * Seçiciyi bekler; GitHub ilk açılışta sayfayı yeniden yüklerse ("Execution context was destroyed")
   * beklemeyi bırakmak yerine süre dolana kadar yeniden dener. Son hatayı da döndürür.
   */
  async function waitAttached(selector, timeout = 20000) {
    const deadline = Date.now() + timeout;
    let lastError = '';
    while (Date.now() < deadline) {
      try {
        const el = await page.waitForSelector(selector, {
          state: 'attached',
          timeout: Math.max(500, deadline - Date.now()),
        });
        if (el) return { el, error: '' };
      } catch (err) {
        lastError = String(err.message || err).split('\n')[0];
        await page.waitForTimeout(250).catch(() => {});
      }
    }
    return { el: null, error: lastError };
  }

  // ① + ② + ③ repo ana sayfası
  await page.goto(`https://github.com/${REPO}`, { waitUntil: 'domcontentloaded' });
  // GitHub "About" bölümünü dar ve geniş düzen için iki kez çizer; biri gizlidir → "attached" bekle.
  const badgeWait = await waitAttached('.rl-badges .rl-stat');
  const badges = badgeWait.el;
  const badgeTexts = await page.$$eval('.rl-badges', (boxes) => {
    const box = boxes.find((b) => b.getClientRects().length) || boxes[0];
    return box
      ? [...box.querySelectorAll('.rl-stat')].map((x) => x.querySelector('.rl-stat__num').textContent.trim())
      : [];
  });
  check(
    '① Rozetler eklendi',
    !!badges && badgeTexts.length === 6,
    badgeTexts.slice(0, 6).join(' | ') || [badgeWait.error, ...warnings].filter(Boolean).join(' / '),
  );
  const visibleBadges = await page.$$eval('.rl-badges', (n) => n.filter((x) => x.getClientRects().length).length);
  check('① Rozetler görünür', visibleBadges >= 1, `${visibleBadges} görünür kutu`);

  const tree = await page.waitForSelector('#rl-tree .rl-tree__group .rl-row', { timeout: 20000 }).catch(() => null);
  const count = await page.textContent('#rl-tree .rl-tree__count').catch(() => '');
  check('② Dosya ağacı yüklendi', !!tree, count);
  const kinds = await page.$$eval('#rl-tree a.rl-file', (n) => [...new Set(n.map((a) => a.dataset.kind))]);
  check(
    '② Dosya türü renkleri',
    kinds.some((k) => k !== 'file'),
    kinds.join(', '),
  );
  const bodyMargin = await page.evaluate(() => getComputedStyle(document.body).marginLeft);
  check('② Sayfa içeriği panel kadar sağa kaydı', parseInt(bodyMargin, 10) >= 200, bodyMargin);

  const vsHref = await page.getAttribute('#rl-vscode .rl-vscode__main', 'href');
  check('③ VS Code butonu', vsHref === `https://vscode.dev/github/${REPO}`, vsHref);
  await page.screenshot({ path: path.join(shots, '1-repo-home.png') });

  // ② klasör aç + dosyaya tıkla (SPA geçişi)
  const dir = await page.$('#rl-tree details.rl-dir > summary');
  if (dir) {
    await dir.click();
    await page.waitForTimeout(300);
  }
  const file = await page.$('#rl-tree a.rl-file');
  const filePath = await file.getAttribute('data-path');
  await file.click();
  await page.waitForURL(/\/blob\//, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const current = await page.$eval('#rl-tree [aria-current="page"]', (n) => n.dataset.path).catch(() => null);
  check('② Dosyaya git + vurgu', current === filePath, `${filePath} → ${page.url().replace('https://github.com', '')}`);
  const vsHref2 = await page.getAttribute('#rl-vscode .rl-vscode__main', 'href');
  check('③ Buton açık dosyayı izliyor', vsHref2?.includes(`/blob/`) && vsHref2.endsWith(filePath), vsHref2);
  const badgesGone = await page.$$eval('.rl-badges', (n) => n.length);
  check('① Rozetler sadece ana sayfada', badgesGone === 0, `${badgesGone} kalan`);
  await page.screenshot({ path: path.join(shots, '2-blob.png') });

  // ② arama
  await page.fill('#rl-tree .rl-tree__search', 'package');
  await page.waitForTimeout(300);
  const hits = await page.$$eval('#rl-tree .rl-result', (n) => n.map((x) => x.title));
  check('② Dosya arama', hits.length > 0 && /package/i.test(hits[0]), hits.slice(0, 3).join(', '));
  await page.screenshot({ path: path.join(shots, '3-search.png') });
  await page.fill('#rl-tree .rl-tree__search', '');

  // ② Satır menüsü → yolu kopyala + boyut ipucu
  const fileRow = page.locator('#rl-tree a.rl-file[data-path="package.json"]');
  const openRowMenu = async () => {
    await fileRow.hover();
    await page.click('#rl-tree .rl-rowaction');
    await page.waitForSelector('#rl-tree .rl-menu:not([hidden])', { timeout: 3000 });
  };
  await openRowMenu();
  const menuLabels = await page.$$eval('#rl-tree .rl-menu__item', (n) => n.map((x) => x.textContent));
  check('② Satır menüsü: 4 işlem', menuLabels.length === 4, menuLabels.join(' | '));
  await page.click('#rl-tree .rl-menu__item:nth-child(1)');
  await page.waitForSelector('#rl-tree .rl-tree__toast:not([hidden])', { timeout: 3000 }).catch(() => {});
  const toast = await page.$eval('#rl-tree .rl-tree__toast', (n) => (n.hidden ? '' : n.textContent));
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  check('② Yolu kopyala', toast.includes('package.json') && clip === 'package.json', `${toast} / pano: ${clip}`);
  const sizeTitle = await fileRow.getAttribute('title');
  check('② Dosya boyutu ipucu', /·\s[\d.,]+\s(B|KB|MB)/.test(sizeTitle || ''), sizeTitle);
  const dirTitle = await page.$eval('#rl-tree details.rl-dir > summary', (n) => n.title);
  check('② Klasör ipucu: dosya sayısı + boyut', /\d+ (dosya|files), [\d.,]+ (B|KB|MB)/.test(dirTitle), dirTitle);

  // ② Kalıcı bağlantı (commit SHA'ya sabit)
  await openRowMenu();
  await page.click('#rl-tree .rl-menu__item:nth-child(2)');
  await page.waitForTimeout(600);
  const perma = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  check('② Kalıcı bağlantı', /\/blob\/[0-9a-f]{40}\/package\.json$/.test(perma), perma);

  // ② Sabitle → üstte listelenir, kaldır → kaybolur
  await openRowMenu();
  await page.click('#rl-tree .rl-menu__item:nth-child(4)');
  await page
    .waitForSelector('#rl-tree .rl-pins:not([hidden]) a[data-path="package.json"]', { timeout: 3000 })
    .catch(() => {});
  const pinned = await page.$$eval('#rl-tree .rl-pins:not([hidden]) .rl-pin__link', (n) =>
    n.map((x) => x.dataset.path),
  );
  check('② Dosya sabitlendi', pinned.length === 1 && pinned[0] === 'package.json', pinned.join(', '));
  await page.waitForSelector('#rl-tree .rl-tree__toast[hidden]', { timeout: 4000 }).catch(() => {});
  await openRowMenu();
  await page.screenshot({ path: path.join(shots, '3b-pins-menu.png') });
  await page.keyboard.press('Escape');
  await page.hover('#rl-tree .rl-pin');
  await page.click('#rl-tree .rl-pin__remove');
  const pinsHidden = await page.$eval('#rl-tree .rl-pins', (n) => n.hidden);
  check('② Sabitleme kaldırıldı', pinsHidden);

  // ② Açık klasörler sayfa yenilenince hatırlanır
  const dirPath = await page.$eval('#rl-tree details.rl-dir:not([open])', (d) => d.dataset.path);
  await page.click(`#rl-tree details.rl-dir[data-path="${dirPath}"] > summary`);
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#rl-tree a.rl-file', { timeout: 15000 });
  await page.waitForTimeout(800);
  const reopened = await page
    .$eval(`#rl-tree details.rl-dir[data-path="${dirPath}"]`, (d) => d.open)
    .catch(() => false);
  check('② Açık klasörler hatırlanıyor', reopened, dirPath);

  // ② Yenile düğmesi
  await page.click('#rl-tree .rl-tree__refresh');
  await page.waitForFunction(
    () =>
      !document.querySelector('#rl-tree .rl-tree__refresh[aria-busy]') && document.querySelector('#rl-tree a.rl-file'),
    null,
    { timeout: 15000 },
  );
  check('② Yenile düğmesi ağacı yeniden yüklüyor', true);

  // ③ menü
  await page.click('#rl-vscode .rl-vscode__caret');
  const menuItems = await page.$$eval('#rl-vscode .rl-vscode__item', (n) => n.map((x) => x.href));
  check(
    '③ Menü: vscode.dev / github.dev / klon',
    menuItems.length === 3 && menuItems[2].startsWith('vscode://'),
    menuItems.map((h) => h.split('/')[2] || h.slice(0, 20)).join(', '),
  );
  await page.screenshot({ path: path.join(shots, '4-vscode-menu.png') });
  await page.keyboard.press('Escape');

  // Paneli gizle / göster
  await page.click('#rl-tree .rl-tree__iconbtn[aria-label]:last-of-type');
  const hidden = await page.$eval('#rl-tree', (n) => n.hidden);
  const toggleVisible = await page.$eval('.rl-tree-toggle', (n) => !n.hidden);
  check('② Panel gizlenebiliyor', hidden && toggleVisible);
  await page.click('.rl-tree-toggle');
  check('② Panel geri açılıyor', !(await page.$eval('#rl-tree', (n) => n.hidden)));

  // Stabilite: issue sayfasında (rozet yok) buton ve ağaç beklemeden gelmeli
  const t0 = Date.now();
  await page.goto(`https://github.com/${REPO}/issues`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#rl-vscode', { state: 'attached', timeout: 10000 });
  const buttonMs = Date.now() - t0;
  check('Stabilite: buton rozetleri beklemiyor', buttonMs < 5000, `${buttonMs} ms`);

  // Stabilite: başka bir repoya SPA geçişi → ağaç yeni repoya geçmeli
  const OTHER = process.env.OTHER || 'sindresorhus/ky';
  await page.goto(`https://github.com/${OTHER}`, { waitUntil: 'domcontentloaded' });
  await page
    .waitForFunction(
      (o) =>
        document.querySelector('#rl-tree .rl-tree__repo')?.title === o &&
        document.querySelector('#rl-tree a.rl-file') &&
        document.querySelector('.rl-badges')?.dataset.key === o,
      OTHER,
      { timeout: 20000 },
    )
    .catch(() => {});
  const treeRepo = await page.$eval('#rl-tree .rl-tree__repo', (n) => n.title).catch(() => '');
  const badgeKey = await page.$eval('.rl-badges', (n) => n.dataset.key).catch(() => '');
  const diag = await page.evaluate(() => ({
    about: [...document.querySelectorAll('h2')].filter((h) => h.textContent.trim() === 'About').length,
    badges: document.querySelectorAll('.rl-badges').length,
    url: location.pathname,
  }));
  check(
    'Stabilite: repo değişince ağaç + rozetler güncellendi',
    treeRepo === OTHER && badgeKey === OTHER,
    `${treeRepo} / ${badgeKey} ${JSON.stringify(diag)} ${warnings.join(' / ')}`,
  );
  const dupes = await page.$$eval('#rl-tree, #rl-vscode', (n) => n.length);
  check('Stabilite: çift eleman yok', dupes === 2, `${dupes}`);

  // Koyu tema ekran görüntüsü
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`https://github.com/${REPO}/blob/main/package.json`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#rl-tree [aria-current="page"]', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, '7-dark-blob.png') });
  await page.goto(`https://github.com/${REPO}`, { waitUntil: 'domcontentloaded' });
  await page
    .waitForFunction(
      () => [...document.querySelectorAll('.rl-badges .rl-stat')].some((n) => n.getClientRects().length),
      null,
      { timeout: 20000 },
    )
    .catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, '8-dark-home.png') });
  const darkBadge = await page.$$eval('.rl-badges', (b) => {
    const box = b.find((x) => x.getClientRects().length);
    return box ? getComputedStyle(box.querySelector('.rl-stat')).backgroundColor : '';
  });
  check('Koyu tema: rozetler koyu zeminde', /rgb\((\d{1,2}), (\d{1,2}), (\d{1,2})\)/.test(darkBadge), darkBadge);
  await page.emulateMedia({ colorScheme: 'light' });

  // Dar ekran: panel kapalı başlamalı (yeni sekme = yeni betik örneği)
  const narrow = await context.newPage();
  await narrow.setViewportSize({ width: 900, height: 800 });
  await narrow.goto(`https://github.com/${REPO}`, { waitUntil: 'domcontentloaded' });
  await narrow.waitForSelector('.rl-tree-toggle', { state: 'attached', timeout: 10000 }).catch(() => {});
  const narrowState = await narrow.evaluate(() => ({
    panelHidden: document.getElementById('rl-tree')?.hidden,
    margin: getComputedStyle(document.body).marginLeft,
  }));
  check(
    'Dar ekran: panel kapalı, içerik kaymıyor',
    narrowState.panelHidden === true && narrowState.margin === '0px',
    JSON.stringify(narrowState),
  );
  await narrow.close();

  // ④ profil
  await page.goto(`https://github.com/${USER}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ContributionCalendar-day[data-level="4"], .ContributionCalendar-day[data-level="3"]', {
    timeout: 20000,
  });
  const colors = await page.evaluate(() =>
    [1, 2, 3, 4].map((l) => {
      const d = document.querySelector(`.ContributionCalendar-day[data-level="${l}"]`);
      return d ? getComputedStyle(d).backgroundColor : null;
    }),
  );
  const gold = colors.filter(Boolean).every((c) => {
    const [r, g, b] = c.match(/\d+/g).map(Number);
    return r > g && g > b; // altın tonları: R > G > B (yeşilde G baskındır)
  });
  check('④ Katkı grafiği altın', gold, colors.join(' '));
  const cal = await page.$('.ContributionCalendar, .js-calendar-graph');
  await (cal || page).screenshot({ path: path.join(shots, '5-gold-graph.png') });
  const treeOnProfile = await page.$('#rl-tree');
  check('② Profil sayfasında panel yok', !treeOnProfile);

  // Popup ("Bu sayfa" kartı için GitHub sekmesi bir repoda olmalı)
  await page.goto(`https://github.com/${REPO}/blob/main/package.json`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#rl-tree a.rl-file', { timeout: 20000 }).catch(() => {});
  const ghTab = await sw.evaluate(async () => {
    for (const t of await chrome.tabs.query({})) {
      const r = await chrome.tabs.sendMessage(t.id, { type: 'whereAmI' }).catch(() => null);
      if (r?.route?.kind === 'repo') return t.id;
    }
    return 0;
  });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/src/popup/popup.html?tab=${ghTab}`);
  await popup.waitForSelector('#here-repo:not([hidden])', { timeout: 10000 }).catch(() => {});
  const hereName = await popup.textContent('#here-name').catch(() => '');
  const hereVs = await popup.getAttribute('#here-vscode', 'href').catch(() => '');
  check(
    'Popup: bu sayfa kartı',
    hereName === REPO && hereVs?.endsWith('/blob/main/package.json'),
    `${hereName} → ${hereVs}`,
  );
  await popup.waitForSelector('#features li');
  await popup
    .waitForFunction(() => document.getElementById('rate-text').textContent !== '—', null, { timeout: 10000 })
    .catch(() => {});
  const feats = await popup.$$eval('#features li', (n) => n.length);
  const rate = await popup.textContent('#rate-text');
  check('Popup: 4 özellik anahtarı + API limiti', feats === 4 && /\d/.test(rate), rate);
  await popup.setViewportSize({ width: 360, height: 640 });
  await popup.screenshot({ path: path.join(shots, '6-popup.png'), fullPage: true });

  // Ayardan altın temayı kapat → anında yeşile dönmeli
  await popup.click('label[for="feat-gold"]');
  await page.bringToFront();
  await page.waitForTimeout(500);
  const offClass = await page.evaluate(() => document.documentElement.classList.contains('rl-gold-off'));
  check('Ayar değişikliği canlı uygulanıyor', offClass);
  await popup.click('label[for="feat-gold"]');

  check('Konsol hatası yok', errors.length === 0, errors.slice(0, 3).join(' / '));
} catch (err) {
  check('Beklenmeyen hata', false, String(err?.stack || err));
} finally {
  await context.close();
  fs.rmSync(userData, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} kontrol geçti. Ekran görüntüleri: ${shots}`);
process.exit(failed ? 1 : 0);
